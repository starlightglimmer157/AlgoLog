async function fetchCodeforcesDomViaTab(targetUrl) {
  // 1. Fast path: try direct credentialed fetch first
  try {
    const res = await fetch(targetUrl, { credentials: 'include' });
    if (res.ok) {
      const html = await res.text();
      if (
        html.includes('problem-statement') ||
        html.includes('status-frame-datatable') ||
        html.includes('program-source-text')
      ) {
        return { ok: true, html };
      }
    }
  } catch {}

  // 2. Reliable path: open a silent background tab so Chrome clears Cloudflare automatically
  return new Promise((resolve) => {
    chrome.tabs.create({ url: targetUrl, active: false }, (tab) => {
      if (!tab?.id) {
        resolve({ ok: false, error: 'Could not open background tab' });
        return;
      }
      const tabId = tab.id;
      let done = false;

      const finish = (payload) => {
        if (done) return;
        done = true;
        clearInterval(poller);
        clearTimeout(timeout);
        chrome.tabs.remove(tabId, () => void chrome.runtime.lastError);
        resolve(payload);
      };

      const poller = setInterval(() => {
        chrome.scripting.executeScript(
          {
            target: { tabId },
            func: () => {
              const stmt = document.querySelector('.problem-statement');
              const table = document.querySelector('.status-frame-datatable');
              const src = document.querySelector('#program-source-text');
              if (stmt || table || src) {
                return document.documentElement.outerHTML;
              }
              return null;
            },
          },
          (results) => {
            if (chrome.runtime.lastError) return;
            const html = results?.[0]?.result;
            if (html) finish({ ok: true, html });
          }
        );
      }, 600);

      const timeout = setTimeout(() => {
        finish({ ok: false, error: 'Timed out waiting for Codeforces page' });
      }, 15000);
    });
  });
}

async function getLeetCodeCsrfToken() {
  try {
    const cookie = await chrome.cookies.get({
      url: 'https://leetcode.com',
      name: 'csrftoken',
    });
    return cookie?.value || '';
  } catch {
    return '';
  }
}

async function leetCodeGraphQL(query, variables = {}, csrfToken = '') {
  const headers = {
    'Content-Type': 'application/json',
    Referer: 'https://leetcode.com',
  };
  if (csrfToken) {
    headers['x-csrftoken'] = csrfToken;
  }
  const res = await fetch('https://leetcode.com/graphql/', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) return null;
  return res.json();
}

/**
 * Paginate LeetCode's authenticated submissionList (with x-csrftoken) to recover
 * the earliest Accepted Unix timestamp and latest Accepted submission ID per titleSlug.
 * Falls back to recentAcSubmissionList if needed so recent solves are guaranteed.
 */
async function fetchLeetCodeAcceptedTimestamps() {
  const bySlug = new Map();
  const csrfToken = await getLeetCodeCsrfToken();
  const limit = 20;
  const maxPages = 50; // up to 1,000 submissions

  const recordSubmission = (slug, ts, id) => {
    if (!slug || !ts) return;
    const prev = bySlug.get(slug);
    if (!prev) {
      bySlug.set(slug, { earliestTs: ts, latestAcId: id || null, latestTs: ts });
    } else {
      if (ts < prev.earliestTs) prev.earliestTs = ts;
      if (ts >= prev.latestTs && id) {
        prev.latestTs = ts;
        prev.latestAcId = id;
      }
    }
  };

  for (let page = 0; page < maxPages; page++) {
    const offset = page * limit;
    try {
      const json = await leetCodeGraphQL(
        `query submissionList($offset: Int!, $limit: Int!, $questionSlug: String!) {
          submissionList(offset: $offset, limit: $limit, questionSlug: $questionSlug) {
            hasNext
            submissions {
              id
              titleSlug
              statusDisplay
              timestamp
            }
          }
        }`,
        { offset, limit, questionSlug: '' },
        csrfToken
      );

      const listObj = json?.data?.submissionList;
      const submissions = listObj?.submissions;
      if (!Array.isArray(submissions) || submissions.length === 0) break;

      for (const s of submissions) {
        if (s?.statusDisplay !== 'Accepted') continue;
        recordSubmission(s.titleSlug, Number(s.timestamp) || 0, s.id);
      }

      if (!listObj.hasNext || submissions.length < limit) break;
    } catch {
      break;
    }
  }

  // Fallback: query recentAcSubmissionList for the signed-in username if submissionList was partial/empty
  if (bySlug.size === 0) {
    try {
      const userJson = await leetCodeGraphQL(
        `query { userStatus { username } }`,
        {},
        csrfToken
      );
      const username = userJson?.data?.userStatus?.username;
      if (username) {
        const recentJson = await leetCodeGraphQL(
          `query recentAc($username: String!, $limit: Int!) {
            recentAcSubmissionList(username: $username, limit: $limit) {
              id
              titleSlug
              timestamp
            }
          }`,
          { username, limit: 20 },
          csrfToken
        );
        for (const s of recentJson?.data?.recentAcSubmissionList || []) {
          recordSubmission(s?.titleSlug, Number(s?.timestamp) || 0, s?.id);
        }
      }
    } catch {}
  }

  return bySlug;
}

/**
 * Fetch the real topic tags for every Accepted question via
 * problemsetQuestionList. The legacy `/api/problems/all/` payload has no tags,
 * which used to leave every synced problem with `topicTags: []`.
 */
async function fetchLeetCodeTopicTags(csrfToken = '') {
  const bySlug = new Map();
  const limit = 500;
  const maxPages = 20; // up to 10,000 questions

  for (let page = 0; page < maxPages; page++) {
    const skip = page * limit;
    try {
      const json = await leetCodeGraphQL(
        `query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
          problemsetQuestionList: questionList(
            categorySlug: $categorySlug
            limit: $limit
            skip: $skip
            filters: $filters
          ) {
            total: totalNum
            questions: data {
              titleSlug
              topicTags { name slug }
            }
          }
        }`,
        {
          categorySlug: '',
          skip,
          limit,
          filters: { status: 'AC' },
        },
        csrfToken
      );

      const list = json?.data?.problemsetQuestionList;
      const questions = list?.questions;
      if (!Array.isArray(questions) || questions.length === 0) break;

      for (const q of questions) {
        if (!q?.titleSlug) continue;
        bySlug.set(q.titleSlug, Array.isArray(q.topicTags) ? q.topicTags : []);
      }

      const total = Number(list?.total) || 0;
      if (questions.length < limit || (total && bySlug.size >= total)) break;
    } catch {
      break;
    }
  }

  return bySlug;
}

chrome.runtime.onMessageExternal.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'FETCH_CF_PAGE' && msg.url) {
    fetchCodeforcesDomViaTab(msg.url).then(sendResponse);
    return true;
  }

  if (msg?.type === 'SYNC_ALL_LEETCODE') {
    (async () => {
      try {
        const csrfToken = await getLeetCodeCsrfToken();
        const [allRes, tsMap, tagMap] = await Promise.all([
          fetch('https://leetcode.com/api/problems/all/', { credentials: 'include' }),
          fetchLeetCodeAcceptedTimestamps(),
          fetchLeetCodeTopicTags(csrfToken),
        ]);
        if (!allRes.ok) throw new Error(`HTTP ${allRes.status}`);
        const data = await allRes.json();
        const acPairs = (data.stat_status_pairs || []).filter((p) => p.status === 'ac');
        const diffMap = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
        const questions = acPairs.map((p) => {
          const slug = p.stat.question__title_slug;
          const meta = tsMap.get(slug);
          return {
            title: p.stat.question__title,
            titleSlug: slug,
            frontendQuestionId: String(p.stat.frontend_question_id),
            difficulty: diffMap[p.difficulty?.level] || 'Medium',
            topicTags: tagMap.get(slug) || [],
            solvedTimestamp: meta?.earliestTs || 0,
            latestAcId: meta?.latestAcId || null,
          };
        });
        sendResponse({ ok: true, questions });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (msg?.type === 'FETCH_LC_SUBMISSION_CODE' && msg.submissionId) {
    (async () => {
      try {
        const csrfToken = await getLeetCodeCsrfToken();
        const j = await leetCodeGraphQL(
          `query submissionDetails($submissionId: Int!) {
            submissionDetails(submissionId: $submissionId) {
              code
              lang { name verboseName }
            }
          }`,
          { submissionId: Number(msg.submissionId) },
          csrfToken
        );
        sendResponse({ ok: true, details: j?.data?.submissionDetails || null });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }
});
