async function fetchCodeforcesDomViaTab(targetUrl) {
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

async function fetchLeetCodeAcceptedTimestamps() {
  const bySlug = new Map();
  const csrfToken = await getLeetCodeCsrfToken();
  const limit = 20;
  const maxPages = 50;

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

async function fetchLeetCodeTopicTags(csrfToken = '') {
  const bySlug = new Map();
  const limit = 500;
  const maxPages = 20;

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

/**
 * Fast authenticated Codeforces scraper:
 * 1. Walks `/submissions/{handle}/page/{page}` (stops immediately on last page).
 * 2. Fetches ONLY `/groups` (the groups the user is actually a member of) and
 *    walks `/group/{groupId}/my/page/{page}` so private group & ITMO EDU solves
 *    are captured in ~3-5 seconds without hanging on unjoined courses.
 */
async function scrapeCodeforcesSubmissionHistory(handle) {
  const accepted = [];
  const seenSubmissionIds = new Set();

  function parseProblemHref(href, fallbackGroupId = '') {
    const text = String(href || '');
    let match = text.match(/\/group\/([^/?#]+)\/contest\/(\d+)\/problem\/([a-zA-Z0-9]+)/i);
    if (match) {
      return {
        groupId: match[1],
        contestId: Number(match[2]),
        index: match[3].toUpperCase(),
        problemsetName: `group-${match[1]}`,
      };
    }
    match = text.match(/\/(?:contest|gym)\/(\d+)\/problem\/([a-zA-Z0-9]+)/i);
    if (match) {
      return {
        groupId: fallbackGroupId || '',
        contestId: Number(match[1]),
        index: match[2].toUpperCase(),
        problemsetName: fallbackGroupId ? `group-${fallbackGroupId}` : '',
      };
    }
    match = text.match(/\/problemset\/problem\/(\d+)\/([a-zA-Z0-9]+)/i);
    if (match) {
      return {
        groupId: fallbackGroupId || '',
        contestId: Number(match[1]),
        index: match[2].toUpperCase(),
        problemsetName: fallbackGroupId ? `group-${fallbackGroupId}` : '',
      };
    }
    match = text.match(/\/problemsets\/acmsguru\/problem\/\d+\/([a-zA-Z0-9]+)/i);
    if (match) {
      return { groupId: '', contestId: 99999, index: match[1].toUpperCase(), problemsetName: 'acmsguru' };
    }
    return {
      groupId: fallbackGroupId || '',
      contestId: null,
      index: '',
      problemsetName: fallbackGroupId ? `group-${fallbackGroupId}` : '',
    };
  }

  function parseRowTimestamp(row) {
    const cells = [...row.querySelectorAll('td')];
    const candidates = [];

    row.querySelectorAll('[data-timestamp], [data-time], [title]').forEach((el) => {
      const ts = el.getAttribute('data-timestamp') || el.getAttribute('data-time');
      if (ts) candidates.push(ts);
      const title = el.getAttribute('title');
      if (title) candidates.push(title);
    });
    candidates.push(row.getAttribute('data-timestamp'), row.getAttribute('data-time'));
    if (cells[1]) candidates.push(cells[1].textContent);

    for (const raw of candidates) {
      const text = String(raw || '').trim();
      if (!text) continue;
      if (/^\d{9,13}$/.test(text)) {
        const n = Number(text);
        return n > 1e12 ? Math.floor(n / 1000) : n;
      }
      const normalized = text.replace(
        /([A-Za-z]{3})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/,
        '$1 $2, $3 $4:$5'
      );
      const parsed = Date.parse(normalized);
      if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed / 1000);
    }
    return 0;
  }

  function cleanTitle(value, index) {
    const raw = String(value || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!raw) return '';
    const prefix = new RegExp(`^${String(index || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[.\\-:]\\s*`, 'i');
    return raw.replace(prefix, '').trim() || raw;
  }

  function extractRowsFromDoc(doc, fallbackGroupId = '') {
    const table = doc.querySelector('table.status-frame-datatable');
    if (!table) return { hasTable: false, freshRows: 0, totalRows: 0 };

    const rows = [...table.querySelectorAll('tr')].filter(
      (row) => row.querySelectorAll('td').length >= 3
    );
    if (!rows.length) return { hasTable: true, freshRows: 0, totalRows: 0 };

    let freshRows = 0;

    for (const row of rows) {
      const submissionLink = row.querySelector('a[href*="/submission/"]');
      const submissionId =
        row.getAttribute('data-submission-id') ||
        (submissionLink?.getAttribute('href') || '').match(/\/submission\/(\d+)/)?.[1] ||
        '';

      const dedupSubKey = submissionId ? `${fallbackGroupId || 'pub'}:${submissionId}` : '';
      if (dedupSubKey) {
        if (seenSubmissionIds.has(dedupSubKey)) continue;
        seenSubmissionIds.add(dedupSubKey);
      }
      freshRows += 1;

      const cells = [...row.querySelectorAll('td')];
      const acceptedCell = row.querySelector('td.verdict-accepted, .verdict-accepted');
      const acceptedText =
        acceptedCell?.textContent?.trim() ||
        cells.map((cell) => cell.textContent.trim()).find((text) => /^(accepted|ok)$/i.test(text)) ||
        '';
      if (!/^(accepted|ok)$/i.test(acceptedText)) continue;

      const problemLink = [...row.querySelectorAll('a[href]')].find((anchor) =>
        /\/problem\/[a-z0-9]+/i.test(anchor.getAttribute('href') || '')
      );
      const href = problemLink?.getAttribute('href') || '';
      if (!href) continue;

      const identity = parseProblemHref(href, fallbackGroupId);
      const indexMatch = href.match(/\/problem\/([a-zA-Z0-9]+)/i);
      const index = (identity.index || indexMatch?.[1] || '').toUpperCase();
      if (!index) continue;

      let absoluteUrl = new URL(href, location.origin).href;
      if (fallbackGroupId && identity.contestId && !absoluteUrl.includes('/group/')) {
        absoluteUrl = `${location.origin}/group/${fallbackGroupId}/contest/${identity.contestId}/problem/${index}`;
      }

      const title = cleanTitle(problemLink.textContent, index);
      accepted.push({
        submissionId,
        title,
        url: absoluteUrl,
        contestId: identity.contestId,
        groupId: identity.groupId,
        problemsetName: identity.problemsetName,
        index,
        timestamp: parseRowTimestamp(row),
        verdict: 'OK',
      });
    }

    return { hasTable: true, freshRows, totalRows: rows.length };
  }

  async function fetchHtmlDoc(path) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(path, {
        credentials: 'include',
        headers: { Accept: 'text/html' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const html = await res.text();
      if (!html || html.includes('Just a moment...')) return null;
      return new DOMParser().parseFromString(html, 'text/html');
    } catch {
      return null;
    }
  }

  // Phase 1: Public/gym submission history (/submissions/{handle}/page/{page})
  for (let page = 1; page <= 25; page += 1) {
    let doc;
    if (page === 1 && document.querySelector('table.status-frame-datatable')) {
      doc = document;
    } else {
      await new Promise((resolve) => setTimeout(resolve, 100));
      doc = await fetchHtmlDoc(`/submissions/${encodeURIComponent(handle)}/page/${page}`);
    }
    if (!doc) break;
    const { hasTable, freshRows, totalRows } = extractRowsFromDoc(doc, '');
    if (!hasTable || !freshRows || totalRows < 50) break;
  }

  // Phase 2: Joined Codeforces Groups ONLY (`/groups` lists only groups this account belongs to)
  const groupIds = new Set();
  const groupsDoc = await fetchHtmlDoc('/groups');
  if (groupsDoc) {
    groupsDoc.querySelectorAll('table a[href*="/group/"], .datatable a[href*="/group/"]').forEach((a) => {
      const m = (a.getAttribute('href') || '').match(/^\/group\/([a-zA-Z0-9_-]+)\/?$/);
      if (m?.[1]) groupIds.add(m[1]);
    });
    // Fallback if group links include /contests
    if (groupIds.size === 0) {
      groupsDoc.querySelectorAll('a[href*="/group/"]').forEach((a) => {
        const m = (a.getAttribute('href') || '').match(/\/group\/([a-zA-Z0-9_-]+)/);
        if (m?.[1]) groupIds.add(m[1]);
      });
    }
  }

  // Walk `/group/{groupId}/my/page/{page}` for each joined group (capped at 15 groups / 10 pages each)
  let groupsChecked = 0;
  for (const groupId of groupIds) {
    if (groupsChecked >= 15) break;
    groupsChecked += 1;

    for (let page = 1; page <= 10; page += 1) {
      await new Promise((resolve) => setTimeout(resolve, 110));
      const gDoc = await fetchHtmlDoc(`/group/${encodeURIComponent(groupId)}/my/page/${page}`);
      if (!gDoc) break;
      const { hasTable, freshRows, totalRows } = extractRowsFromDoc(gDoc, groupId);
      if (!hasTable || !freshRows || totalRows < 50) break;
    }
  }

  return accepted;
}

async function fetchCodeforcesSubmissionHistoryViaTab(handle) {
  const startUrl = `https://codeforces.com/submissions/${encodeURIComponent(handle)}/page/1`;

  return new Promise((resolve) => {
    chrome.tabs.create({ url: startUrl, active: false }, (tab) => {
      if (!tab?.id) {
        resolve({ ok: false, error: 'Could not open a Codeforces submission-history tab.' });
        return;
      }
      const tabId = tab.id;
      let done = false;
      let blockedPolls = 0;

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
              if (document.querySelector('table.status-frame-datatable')) return 'ready';
              const text = `${document.title || ''} ${(document.body?.innerText || '').slice(0, 400)}`;
              return /just a moment|attention required|checking your browser|cf-challenge/i.test(text)
                ? 'blocked'
                : 'loading';
            },
          },
          (results) => {
            if (chrome.runtime.lastError) return;
            const state = results?.[0]?.result;
            if (state === 'blocked') {
              blockedPolls += 1;
              if (blockedPolls < 15) return;
              clearInterval(poller);
              finish({ ok: false, error: 'Codeforces blocked the background tab. Sign in and retry.' });
              return;
            }
            blockedPolls = 0;
            if (state !== 'ready') return;
            clearInterval(poller);

            chrome.scripting.executeScript(
              {
                target: { tabId },
                func: scrapeCodeforcesSubmissionHistory,
                args: [handle],
              },
              (scrapeResults) => {
                if (chrome.runtime.lastError) {
                  finish({ ok: false, error: chrome.runtime.lastError.message });
                  return;
                }
                const submissions = scrapeResults?.[0]?.result;
                if (Array.isArray(submissions)) {
                  finish({ ok: true, submissions, handle });
                } else {
                  finish({ ok: false, error: 'Could not read Codeforces submission history.' });
                }
              }
            );
          }
        );
      }, 600);

      const timeout = setTimeout(() => {
        finish({ ok: false, error: 'Timed out reading Codeforces submission history.' });
      }, 45000);
    });
  });
}

chrome.runtime.onMessageExternal.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'FETCH_CF_PAGE' && msg.url) {
    fetchCodeforcesDomViaTab(msg.url).then(sendResponse);
    return true;
  }

  if (msg?.type === 'SYNC_ALL_CODEFORCES') {
    (async () => {
      try {
        const handle = String(msg.handle || '')
          .trim()
          .replace(/^@+/, '');
        if (!/^[a-zA-Z0-9_.-]{1,32}$/.test(handle)) {
          sendResponse({ ok: false, error: 'Enter a single valid Codeforces handle.' });
          return;
        }
        const result = await fetchCodeforcesSubmissionHistoryViaTab(handle);
        sendResponse(result);
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Codeforces history sync failed.' });
      }
    })();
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