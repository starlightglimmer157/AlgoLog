/**
 * Optional ownership verification for platform handles.
 *
 * A short code is generated locally and the user places it in a public profile
 * field. We then read that public field back through the platform API and only
 * lock/update the handle when the code is present.
 */

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateOwnershipCode() {
  const bytes = new Uint8Array(3);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  const suffix = Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
  return `ALGO-${suffix}`;
}

export function codeAppearsIn(value, code) {
  const haystack = String(value || '').toLowerCase();
  const needle = String(code || '').trim().toLowerCase();
  return Boolean(needle) && haystack.includes(needle);
}

export async function verifyCodeforcesOwnership(handle, code, { signal } = {}) {
  const cleanHandle = String(handle || '').trim().replace(/^@+/, '');
  if (!cleanHandle) throw new Error('Enter your Codeforces handle first.');
  const res = await fetch(
    `https://codeforces.com/api/user.info?handles=${encodeURIComponent(cleanHandle)}`,
    { signal }
  );
  if (!res.ok) throw new Error(`Codeforces responded with HTTP ${res.status}`);
  const json = await res.json();
  const user = json?.result?.[0];
  if (json?.status !== 'OK' || !user) {
    throw new Error(json?.comment || `Codeforces could not find "${cleanHandle}".`);
  }
  const publicName = [user.firstName, user.lastName].filter(Boolean).join(' ');
  return codeAppearsIn(publicName, code);
}

export async function verifyLeetCodeOwnership(handle, code, { signal } = {}) {
  const cleanHandle = String(handle || '').trim();
  if (!cleanHandle) throw new Error('Enter your LeetCode username first.');
  const query = `
    query verifyHandle($username: String!) {
      matchedUser(username: $username) {
        username
        profile {
          aboutMe
          realName
        }
      }
    }
  `;
  const res = await fetch('/api/leetcode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { username: cleanHandle } }),
    signal,
  });
  if (!res.ok) throw new Error(`LeetCode proxy responded with HTTP ${res.status}`);
  const json = await res.json();
  const profile = json?.data?.matchedUser?.profile;
  if (!json?.data?.matchedUser) {
    throw new Error(`No public LeetCode profile found for "${cleanHandle}".`);
  }
  return codeAppearsIn(`${profile?.realName || ''} ${profile?.aboutMe || ''}`, code);
}

export async function verifyPlatformOwnership(platform, handle, code, options = {}) {
  if (platform === 'Codeforces') return verifyCodeforcesOwnership(handle, code, options);
  if (platform === 'LeetCode') return verifyLeetCodeOwnership(handle, code, options);
  return false;
}
