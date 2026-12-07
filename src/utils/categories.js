import { normalizeDifficultyBucket } from './analytics.js';

/**
 * AlgoLog pattern library
 * ───────────────────────
 * Every solved problem is assigned to exactly one of the 16 core patterns.
 * Tags arrive from LeetCode and Codeforces with wildly different casing and
 * aliases ("dp", "Dynamic Programming", "graphs", "Graph", "1-D Dynamic
 * Programming", ...). We normalise them to a single lowercase key and then pick
 * the most specific matching pattern using a fixed precedence list.
 *
 * Secondary tags are kept on the derived problem metadata so the row can show
 * primary + secondary pills and the "Other Topics" drawer can surface niche
 * sub-patterns without ever creating duplicate cards.
 */

export const CORE_CATEGORY_DEFS = [
  {
    id: 'arrays-hashing',
    title: 'Arrays & Hashing',
    keys: [
      'array', 'arrays', 'hash table', 'hash map', 'hashmap', 'hash set', 'hashset',
      'hashing', 'hash function', 'string', 'strings', 'sorting', 'sort', 'sortings',
      'counting', 'prefix sum', 'prefix sums', 'simulation', 'constructive algorithms',
      'implementation', 'data structures', 'design', 'database', 'concurrency', 'shell',
      'rolling hash', 'string matching', 'bucket sort', 'radix sort', 'merge sort',
      'counting sort', 'divide and conquer', 'interactive', 'expression parsing',
      'brute force', 'special', '*special', 'hacks', 'ternary search',
      // Aliases that previously slipped through as duplicate sub-patterns.
      'constructive', 'frequency counting', 'frequency analysis', 'frequency count',
      'boyer moore voting', 'boyer moore majority vote algorithm',
      'kmp algorithm', 'knuth morris pratt algorithm',
    ],
    labelKeys: ['array', 'arrays', 'hash table', 'hash map', 'hashmap', 'hash set', 'hashset', 'hashing', 'string', 'strings'],
  },
  {
    id: 'two-pointers',
    title: 'Two Pointers',
    keys: [
      'two pointers', 'two pointer', 'slow & fast pointers', 'slow and fast pointers',
      'fast and slow pointers', 'slow fast pointers', 'floyd cycle detection',
      'dutch national flag', 'dutch flag', 'three pointers',
    ],
    labelKeys: ['two pointers', 'two pointer'],
  },
  {
    id: 'sliding-window',
    title: 'Sliding Window',
    keys: ['sliding window', 'sliding windows', 'fixed window', 'variable window'],
    labelKeys: ['sliding window', 'sliding windows'],
  },
  {
    id: 'binary-search',
    title: 'Binary Search',
    keys: ['binary search', 'binary searching', 'ternary search', 'binary search on answer'],
    labelKeys: ['binary search', 'binary searching'],
  },
  {
    id: 'linked-list',
    title: 'Linked List',
    keys: ['linked list', 'linkedlist', 'singly linked list', 'doubly linked list', 'doubly-linked list'],
    labelKeys: ['linked list', 'linkedlist'],
  },
  {
    id: 'stack',
    title: 'Stack',
    keys: ['stack', 'stacks', 'monotonic stack', 'queue', 'queues', 'monotonic queue'],
    labelKeys: ['stack', 'stacks'],
  },
  {
    id: 'trees',
    title: 'Trees',
    keys: [
      'tree', 'trees', 'binary tree', 'binary search tree', 'bst', 'binary indexed tree',
      'fenwick tree', 'segment tree', 'ordered set', 'tree set', 'binary lifting',
      'lowest common ancestor', 'lca', 'tree traversal',
    ],
    labelKeys: ['tree', 'trees', 'binary tree', 'binary search tree', 'bst'],
  },
  {
    id: 'tries',
    title: 'Tries',
    keys: ['trie', 'tries', 'prefix tree', 'suffix array', 'suffix tree', 'string suffix structures', 'radix tree'],
    labelKeys: ['trie', 'tries', 'prefix tree'],
  },
  {
    id: 'backtracking',
    title: 'Backtracking',
    keys: ['backtracking', 'backtrack', 'recursion', 'recursive', 'permutations', 'subsets', 'combination sum', 'n-queens'],
    labelKeys: ['backtracking', 'backtrack'],
  },
  {
    id: 'heap',
    title: 'Heap / Priority Queue',
    keys: [
      'heap', 'heaps', 'heap (priority queue)', 'priority queue', 'priority queues',
      'quickselect', 'data stream', 'two heaps', 'kth largest',
    ],
    labelKeys: ['heap', 'heaps', 'heap (priority queue)', 'priority queue', 'priority queues'],
  },
  {
    id: 'graphs',
    title: 'Graphs',
    keys: [
      'graph', 'graphs', 'advanced graphs', 'advanced graph', 'shortest path', 'shortest paths',
      'union find', 'disjoint set', 'disjoint sets', 'dsu', 'topological sort',
      'topological sorting', 'bfs', 'dfs', 'breadth first search', 'depth first search',
      'breadth-first search', 'depth-first search', 'dijkstra', 'bellman ford',
      'bellman-ford', 'floyd warshall', 'floyd-warshall', 'minimum spanning tree', 'mst',
      'strongly connected components', 'scc', 'bipartite', 'graph matchings', 'network flow',
      'max flow', '2 sat', '2-sat', 'eulerian path', 'hamiltonian path', 'articulation points', 'bridges',
      // Codeforces graph tags that had no home before and silently fell through
      // to Arrays & Hashing instead of showing the real pattern.
      'dfs and similar', 'flow', 'flows', 'minimum cut', 'graph coloring', 'strongly connected component',
    ],
    labelKeys: ['graph', 'graphs', 'advanced graphs', 'advanced graph'],
  },
  {
    id: 'dp',
    title: 'Dynamic Programming',
    keys: [
      'dynamic programming', 'dp', '1 d dynamic programming', '2 d dynamic programming',
      '1-d dynamic programming', '2-d dynamic programming', 'memoization', 'memoisation',
      'recursion with memoization', 'knapsack', 'knapsack problem', 'complete knapsack', 'longest common subsequence',
      'digit dp', 'bitmask dp', 'dp on trees', 'tree dp',
      'meet in the middle', 'meet-in-the-middle',
      'kadane', 'kadanes algorithm', "kadane's algorithm", 'maximum subarray',
      // Consolidated DP sub-patterns that should appear as pill badges inside DP card
      '0/1 knapsack', 'unbounded knapsack', 'longest increasing subsequence', 'lis',
      'edit distance', 'minimum path sum', 'maximum path sum', 'coin change',
      'house robber', 'palindromic substring', 'interleaving string',
      'target sum', 'partition equal subset sum', 'word break',
    ],
    labelKeys: [
      'dynamic programming', 'dp', '1 d dynamic programming', '2 d dynamic programming',
      '1-d dynamic programming', '2-d dynamic programming', 'memoization', 'memoisation',
      'kadane', 'kadanes algorithm', "kadane's algorithm", 'maximum subarray',
    ],
  },
  {
    id: 'greedy',
    title: 'Greedy',
    keys: ['greedy', 'greedy algorithm', 'greedy algorithms', 'greedy choice'],
    labelKeys: ['greedy', 'greedy algorithm', 'greedy algorithms'],
  },
  {
    id: 'intervals',
    title: 'Intervals',
    keys: ['interval', 'intervals', 'merge intervals', 'sweep line', 'line sweep', 'scheduling', 'schedules'],
    labelKeys: ['interval', 'intervals'],
  },
  {
    id: 'bit-manipulation',
    title: 'Bit Manipulation',
    keys: ['bit manipulation', 'bitmask', 'bitmasks', 'bitwise', 'bitwise xor', 'xor', 'bitset'],
    labelKeys: ['bit manipulation', 'bitmask', 'bitmasks', 'bitwise', 'bitwise xor', 'xor', 'bitset'],
  },
  {
    id: 'math-geometry',
    title: 'Math & Geometry',
    keys: [
      'math', 'mathematics', 'geometry', 'number theory', 'combinatorics', 'matrix', 'matrices',
      'probability', 'probabilities', 'probability and statistics', 'game theory', 'games',
      'brainteaser', 'brain teaser', 'enumeration', 'fft', 'chinese remainder theorem',
      'randomized', 'arithmetic', 'algebra', 'calculus', 'linear algebra', 'prime factorization',
      'gcd', 'lcm',
    ],
    labelKeys: ['math', 'mathematics', 'geometry', 'number theory', 'combinatorics'],
  },
];

/**
 * Most-specific → broadest. A problem that carries several tags is placed in
 * the first category it matches in this list, never in more than one.
 * Jump Game (Greedy + DP + Array) therefore lands in Greedy only.
 */
export const CATEGORY_PRECEDENCE = [
  'tries',
  'sliding-window',
  'two-pointers',
  'binary-search',
  'heap',
  'backtracking',
  'greedy',
  'intervals',
  'bit-manipulation',
  'trees',
  'graphs',
  'linked-list',
  'stack',
  'dp',
  'math-geometry',
  'arrays-hashing',
];

export const CORE_CATEGORIES = CORE_CATEGORY_DEFS;

export const CORE_CATEGORY_BY_ID = CORE_CATEGORIES.reduce((acc, category) => {
  acc[category.id] = category;
  return acc;
}, {});

const CATEGORY_ID_BY_TITLE = CORE_CATEGORIES.reduce((acc, category) => {
  acc[category.title.toLowerCase()] = category.id;
  return acc;
}, {});

// The deterministic rules below label DP problems as "1-D / 2-D Dynamic
// Programming" while the pattern library keeps a single Dynamic Programming
// card. Resolve both sub-labels back to that card.
for (const alias of [
  '1-d dynamic programming',
  '1 d dynamic programming',
  '2-d dynamic programming',
  '2 d dynamic programming',
  '1d dp',
  '2d dp',
  '1-d dp',
  '2-d dp',
  'knapsack problem',
  'complete knapsack',
  'longest common subsequence',
]) {
  CATEGORY_ID_BY_TITLE[alias] = 'dp';
}

/** Resolve a stored / AI-assigned category title to its canonical id. */
export function categoryIdFromTitle(title) {
  const key = String(title || '').trim().toLowerCase();
  return CATEGORY_ID_BY_TITLE[key] || null;
}

const PRECEDENCE_INDEX = CATEGORY_PRECEDENCE.reduce((acc, id, index) => {
  acc[id] = index;
  return acc;
}, {});

/** Broad umbrella tags that should never be repeated as secondary pills. */
const BROAD_UMBRELLA_KEYS = new Set([
  'array', 'arrays', 'hash table', 'hash map', 'hashmap', 'hash set', 'hashset', 'hashing',
  'string', 'strings', 'implementation', 'data structures', 'brute force', 'sort', 'sorting',
  'sortings', 'matrix', 'matrices', 'math', 'mathematics', 'design', 'database', 'concurrency',
  'shell', 'special', '*special', 'interactive',
  // Sub-patterns that should appear as pill badges inside the Dynamic Programming card,
  // not as separate cards in the Other Topics drawer.
  '1d dp', '2d dp', '1-d dp', '2-d dp',
]);

const TAG_DISPLAY = {
  array: 'Array',
  arrays: 'Arrays',
  'hash table': 'Hash Table',
  'hash map': 'Hash Map',
  hashmap: 'Hash Map',
  'hash set': 'Hash Set',
  hashset: 'Hash Set',
  hashing: 'Hashing',
  string: 'String',
  strings: 'Strings',
  sorting: 'Sorting',
  sort: 'Sort',
  sortings: 'Sorting',
  'prefix sum': 'Prefix Sum',
  'prefix sums': 'Prefix Sum',
  'two pointers': 'Two Pointers',
  'two pointer': 'Two Pointers',
  'sliding window': 'Sliding Window',
  'binary search': 'Binary Search',
  'linked list': 'Linked List',
  linkedlist: 'Linked List',
  stack: 'Stack',
  'monotonic stack': 'Monotonic Stack',
  queue: 'Queue',
  tree: 'Tree',
  trees: 'Trees',
  'binary tree': 'Binary Tree',
  'binary search tree': 'Binary Search Tree',
  bst: 'BST',
  trie: 'Trie',
  tries: 'Tries',
  'prefix tree': 'Prefix Tree',
  backtracking: 'Backtracking',
  recursion: 'Recursion',
  recursive: 'Recursion',
  heap: 'Heap',
  'heap (priority queue)': 'Heap (Priority Queue)',
  'priority queue': 'Priority Queue',
  'quickselect': 'Quickselect',
  'data stream': 'Data Stream',
  'two heaps': 'Two Heaps',
  graph: 'Graph',
  graphs: 'Graphs',
  'advanced graphs': 'Advanced Graphs',
  'shortest path': 'Shortest Path',
  'shortest paths': 'Shortest Path',
  'union find': 'Union Find',
  'disjoint set': 'Disjoint Set',
  dsu: 'DSU',
  'topological sort': 'Topological Sort',
  'topological sorting': 'Topological Sort',
  bfs: 'BFS',
  dfs: 'DFS',
  'breadth first search': 'Breadth-First Search',
  'depth first search': 'Depth-First Search',
  'breadth-first search': 'Breadth-First Search',
  'depth-first search': 'Depth-First Search',
  dijkstra: 'Dijkstra',
  'minimum spanning tree': 'Minimum Spanning Tree',
  mst: 'MST',
  'strongly connected components': 'Strongly Connected Components',
  scc: 'SCC',
  '2 sat': '2-SAT',
  '2-sat': '2-SAT',
  'dynamic programming': 'Dynamic Programming',
  dp: 'DP',
  memoization: 'Memoization',
  memoisation: 'Memoization',
  greedy: 'Greedy',
  interval: 'Interval',
  intervals: 'Intervals',
  'sweep line': 'Sweep Line',
  'line sweep': 'Line Sweep',
  'bit manipulation': 'Bit Manipulation',
  bitmask: 'Bitmask',
  bitmasks: 'Bitmask',
  bitwise: 'Bitwise',
  'bitwise xor': 'Bitwise XOR',
  xor: 'XOR',
  bitset: 'Bitset',
  'frequency counting': 'Frequency Counting',
  'frequency analysis': 'Frequency Analysis',
  'frequency count': 'Frequency Counting',
  constructive: 'Constructive',
  'boyer moore voting': 'Boyer-Moore Voting',
  'boyer moore majority vote algorithm': 'Boyer-Moore Majority Vote',
  'kmp algorithm': 'KMP Algorithm',
  'knuth morris pratt algorithm': 'KMP Algorithm',
  math: 'Math',
  mathematics: 'Mathematics',
  geometry: 'Geometry',
  'number theory': 'Number Theory',
  combinatorics: 'Combinatorics',
  matrix: 'Matrix',
  matrices: 'Matrix',
  'game theory': 'Game Theory',
  games: 'Games',
  enumeration: 'Enumeration',
  simulation: 'Simulation',
  'constructive algorithms': 'Constructive Algorithms',
  'divide and conquer': 'Divide & Conquer',
  'rolling hash': 'Rolling Hash',
  'string matching': 'String Matching',
  'segment tree': 'Segment Tree',
  'binary indexed tree': 'Binary Indexed Tree',
  'fenwick tree': 'Fenwick Tree',
  'ordered set': 'Ordered Set',
  'suffix array': 'Suffix Array',
  'suffix tree': 'Suffix Tree',
  'meet in the middle': 'Meet in the Middle',
  'meet-in-the-middle': 'Meet in the Middle',
  'slow & fast pointers': 'Slow & Fast Pointers',
  'slow and fast pointers': 'Slow & Fast Pointers',
  'fast and slow pointers': 'Slow & Fast Pointers',
  'slow fast pointers': 'Slow & Fast Pointers',
  'floyd cycle detection': 'Floyd Cycle Detection',
  'dutch national flag': 'Dutch National Flag',
  'dutch flag': 'Dutch National Flag',
  'three pointers': 'Three Pointers',
  'probability and statistics': 'Probability & Statistics',
  'chinese remainder theorem': 'Chinese Remainder Theorem',
  'brainteaser': 'Brainteaser',
  'brain teaser': 'Brainteaser',
  'prime factorization': 'Prime Factorization',
  gcd: 'GCD',
  lcm: 'LCM',
  fft: 'FFT',
  'dfs and similar': 'DFS & Similar',
  flows: 'Flows',
  flow: 'Flows',
  'minimum cut': 'Minimum Cut',
  'graph coloring': 'Graph Coloring',
  'meet in the middle': 'Meet in the Middle',
  hacks: 'Hacks',
  'ternary search': 'Ternary Search',
  'design': 'Design',
  'database': 'Database',
  'shell': 'Shell',
};

export function normalizeTagKey(tag) {
  return String(tag ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s*&\s*/g, ' & ')
    .replace(/\s*\/\s*/g, ' / ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function canonicalTagLabel(key) {
  if (TAG_DISPLAY[key]) return TAG_DISPLAY[key];
  // Capitalise word starts only: `\b\w` used to turn "Kadane's" into
  // "Kadane'S" because the apostrophe is a word boundary.
  return key.replace(/(^|[\s/&])([a-z])/g, (_, lead, char) => `${lead}${char.toUpperCase()}`);
}

// Build a single tag → category lookup. Iterating in precedence order means a
// tag that appears in more than one category list resolves to the most
// specific category (first occurrence wins).
const TAG_TO_CATEGORY = new Map();
for (const categoryId of CATEGORY_PRECEDENCE) {
  const category = CORE_CATEGORY_BY_ID[categoryId];
  for (const rawKey of category.keys) {
    const key = normalizeTagKey(rawKey);
    if (!TAG_TO_CATEGORY.has(key)) TAG_TO_CATEGORY.set(key, categoryId);
  }
}

export const CORE_TAG_KEYS = new Set(TAG_TO_CATEGORY.keys());

/**
 * Collect every tag-ish value a synced document can carry.
 *
 * LeetCode syncs `topics` + `tags` as plain strings, the extension stores
 * `topicTags: [{ name }]`, Codeforces syncs `tags`, and some legacy rows kept a
 * comma separated string. Reading only `problem.tags` made every other shape
 * look tagless, which silently bucketed the problem into `Arrays & Hashing`.
 */
export function collectProblemTagStrings(problem) {
  const out = [];
  const visit = (value) => {
    if (value === null || value === undefined) return;
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (typeof value === 'object') {
      visit(value.name ?? value.label ?? value.tag ?? value.title ?? value.slug);
      return;
    }
    const text = String(value).trim();
    if (!text) return;
    if (/[,;|]/.test(text)) {
      text.split(/[,;|]/).forEach((part) => {
        const clean = part.trim();
        if (clean) out.push(clean);
      });
      return;
    }
    out.push(text);
  };

  visit(problem?.topics);
  visit(problem?.tags);
  visit(problem?.topicTags);
  visit(problem?.rawTags);
  visit(problem?.subPattern);

  return out;
}

/**
 * Normalise a problem's topics + tags into a deduplicated, case-insensitive
 * list of `{ key, label }` objects. Preserves first-seen display casing via the
 * canonical label map so "dp" and "Dynamic Programming" collapse to one pill.
 */
export function normalizeProblemTags(problem) {
  const seen = new Set();
  const out = [];
  for (const tag of collectProblemTagStrings(problem)) {
    const key = normalizeTagKey(tag);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, label: canonicalTagLabel(key) });
  }
  return out;
}

export function resolvePrimaryCategory(tags = []) {
  let bestId = 'arrays-hashing';
  let bestRank = PRECEDENCE_INDEX[bestId];
  let found = false;
  for (const tag of tags) {
    const id = TAG_TO_CATEGORY.get(tag.key);
    if (!id) continue;
    const rank = PRECEDENCE_INDEX[id] ?? Number.MAX_SAFE_INTEGER;
    if (!found || rank < bestRank) {
      bestId = id;
      bestRank = rank;
      found = true;
    }
  }
  return bestId;
}

/**
 * Curated slug/title rules that run before the generic tag resolver.
 *
 * LeetCode tags every DP problem with "Array" as well, and the tag precedence
 * list intentionally favours the more specific technique. These rules make the
 * canonical problems deterministic even when tags are missing or noisy (for
 * example older synced rows that only stored `Arrays & Hashing`).
 */
const DETERMINISTIC_PATTERN_RULES = [
  {
    categoryId: 'dp',
    subPattern: '1-D Dynamic Programming',
    slugs: [
      'coin-change',
      'coin-change-ii',
      'climbing-stairs',
      'house-robber',
      'house-robber-ii',
      'decode-ways',
      'word-break',
      'longest-increasing-subsequence',
      'partition-equal-subset-sum',
      'maximum-product-subarray',
      'palindromic-substrings',
      'integer-break',
    ],
  },
  {
    categoryId: 'dp',
    subPattern: '2-D Dynamic Programming',
    slugs: [
      'unique-paths',
      'unique-paths-ii',
      'edit-distance',
      'longest-common-subsequence',
      'interleaving-string',
      'distinct-subsequences',
      'target-sum',
      'best-time-to-buy-and-sell-stock-with-cooldown',
    ],
  },
  {
    categoryId: 'two-pointers',
    slugs: [
      'two-sum-ii-input-array-is-sorted',
      '3sum',
      'container-with-most-water',
      'trapping-rain-water',
      'valid-palindrome',
      'move-zeroes',
    ],
  },
  {
    categoryId: 'sliding-window',
    slugs: [
      'longest-substring-without-repeating-characters',
      'minimum-window-substring',
      'longest-repeating-character-replacement',
      'permutation-in-string',
      'find-all-anagrams-in-a-string',
    ],
  },
  {
    categoryId: 'binary-search',
    slugs: [
      'binary-search',
      'koko-eating-bananas',
      'search-in-rotated-sorted-array',
      'find-minimum-in-rotated-sorted-array',
      'median-of-two-sorted-arrays',
      'search-a-2d-matrix',
    ],
  },
  {
    categoryId: 'linked-list',
    slugs: [
      'reverse-linked-list',
      'merge-two-sorted-lists',
      'linked-list-cycle',
      'reorder-list',
      'remove-nth-node-from-end-of-list',
      'lru-cache',
      'merge-k-sorted-lists',
    ],
  },
  {
    categoryId: 'trees',
    slugs: [
      'invert-binary-tree',
      'maximum-depth-of-binary-tree',
      'binary-tree-level-order-traversal',
      'same-tree',
      'diameter-of-binary-tree',
      'lowest-common-ancestor-of-a-binary-search-tree',
      'binary-tree-maximum-path-sum',
    ],
  },
  {
    categoryId: 'graphs',
    slugs: [
      'number-of-islands',
      'clone-graph',
      'course-schedule',
      'course-schedule-ii',
      'pacific-atlantic-water-flow',
      'word-ladder',
      'network-delay-time',
    ],
  },
];

function normalizeProblemSlug(value) {
  const text = String(value ?? '').trim();
  const fromUrl = text.match(/\/problems\/([^/?#]+)/i);
  const base = fromUrl ? fromUrl[1] : text;
  return base
    .toLowerCase()
    .replace(/^https?:\/\/[^/]+\/problems\//, '')
    .replace(/^lc-/, '')
    .replace(/^cf-/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Return the curated assignment for a problem slug/title, or `null` when the
 * generic tag resolver should decide.
 */
export function getDeterministicPatternAssignment(problem) {
  const candidates = new Set();
  for (const raw of [
    problem?.sourceId,
    problem?.titleSlug,
    problem?.slug,
    problem?.id,
    problem?.url,
    problem?.title,
  ]) {
    const slug = normalizeProblemSlug(raw);
    if (slug) candidates.add(slug);
  }
  if (!candidates.size) return null;

  for (const rule of DETERMINISTIC_PATTERN_RULES) {
    if (rule.slugs.some((slug) => candidates.has(slug))) {
      return { categoryId: rule.categoryId, subPattern: rule.subPattern || '' };
    }
  }
  return null;
}
/**
 * Derive the single primary pattern plus secondary tags for a problem.
 * Secondary tags exclude the primary pattern's own label tags and broad
 * umbrella tags so pills stay meaningful and never duplicate the card title.
 */
export function getProblemPatternMeta(problem) {
  const tags = normalizeProblemTags(problem);
  // A semantic (AI) assignment always wins over generic platform tags, so
  // "Contains Duplicate" and "Course Schedule" never share a bucket just
  // because both carry the `Array` tag. Deterministic slug rules override
  // stale auto assignments but never an AI assignment or a manual move.
  const isAiAssigned = problem?.categorizedBy === 'ai';
  const storedCategoryId = problem?.customAssigned ? null : categoryIdFromTitle(problem?.primaryCategory);
  const ruleAssignment = isAiAssigned ? null : getDeterministicPatternAssignment(problem);
  const categoryId = ruleAssignment?.categoryId || storedCategoryId || resolvePrimaryCategory(tags);
  const primaryCategory = CORE_CATEGORY_BY_ID[categoryId] || CORE_CATEGORY_BY_ID['arrays-hashing'];
  const labelKeys = new Set(primaryCategory.labelKeys.map(normalizeTagKey));
  const secondaryTags = [];
  const seen = new Set();
  for (const tag of tags) {
    if (seen.has(tag.key)) continue;
    if (BROAD_UMBRELLA_KEYS.has(tag.key)) continue;
    if (labelKeys.has(tag.key)) continue;
    seen.add(tag.key);
    secondaryTags.push(tag);
  }
  const subPattern = String(ruleAssignment?.subPattern || problem?.subPattern || '').trim();
  if (subPattern) {
    const key = normalizeTagKey(subPattern);
    if (key && key !== normalizeTagKey(primaryCategory.title) && !seen.has(key)) {
      seen.add(key);
      secondaryTags.push({ key, label: subPattern });
    }
  }
  return {
    tags,
    primaryCategory,
    secondaryTags,
    categoryId,
    subPattern,
  };
}

/**
 * Curated niche / sub-pattern topics for the collapsible "Other Topics" drawer.
 * Keys are normalised with the same helper, so aliases and casing differences
 * collapse into a single count.
 */
export const NICHE_TOPIC_DEFS = [
  { id: 'slow-fast-pointers', label: 'Slow & Fast Pointers', keys: ['slow & fast pointers', 'slow and fast pointers', 'fast and slow pointers', 'slow fast pointers', 'floyd cycle detection'] },
  { id: 'dutch-national-flag', label: 'Dutch National Flag', keys: ['dutch national flag', 'dutch flag'] },
  { id: 'prefix-sum', label: 'Prefix Sum', keys: ['prefix sum', 'prefix sums'] },
  { id: 'monotonic-stack', label: 'Monotonic Stack', keys: ['monotonic stack'] },
  { id: 'sorting', label: 'Sorting', keys: ['sorting', 'sort', 'sortings'] },
  { id: 'simulation', label: 'Simulation', keys: ['simulation'] },
  { id: 'constructive-algorithms', label: 'Constructive Algorithms', keys: ['constructive algorithms', 'constructive'] },
  { id: 'bitwise-xor', label: 'Bitwise XOR', keys: ['bitwise xor', 'xor'] },
  { id: 'frequency-counting', label: 'Frequency Counting', keys: ['frequency counting', 'frequency analysis', 'frequency count'] },
  { id: 'boyer-moore-voting', label: 'Boyer-Moore Voting', keys: ['boyer moore voting', 'boyer moore majority vote algorithm'] },
  { id: 'two-heaps', label: 'Two Heaps', keys: ['two heaps'] },
  { id: 'matrix-traversal', label: 'Matrix Traversal', keys: ['matrix', 'matrices'] },
  { id: 'topological-sort', label: 'Topological Sort', keys: ['topological sort', 'topological sorting'] },
  { id: 'union-find', label: 'Union Find', keys: ['union find', 'disjoint set', 'disjoint sets', 'dsu'] },
  { id: 'shortest-path', label: 'Shortest Path', keys: ['shortest path', 'shortest paths', 'dijkstra', 'bellman ford', 'bellman-ford', 'floyd warshall', 'floyd-warshall'] },
  { id: 'segment-tree', label: 'Segment Tree', keys: ['segment tree'] },
  { id: 'binary-indexed-tree', label: 'Binary Indexed Tree', keys: ['binary indexed tree', 'fenwick tree'] },
  { id: 'trie-prefix-tree', label: 'Trie / Prefix Tree', keys: ['trie', 'tries', 'prefix tree'] },
  { id: 'memoization', label: 'Memoization', keys: ['memoization', 'memoisation'] },
  { id: 'divide-conquer', label: 'Divide & Conquer', keys: ['divide and conquer'] },
  { id: 'recursion', label: 'Recursion', keys: ['recursion', 'recursive'] },
  { id: 'rolling-hash', label: 'Rolling Hash', keys: ['rolling hash'] },
  { id: 'string-matching', label: 'String Matching', keys: ['string matching'] },
  { id: 'game-theory', label: 'Game Theory', keys: ['game theory', 'games'] },
  { id: 'number-theory', label: 'Number Theory', keys: ['number theory'] },
  { id: 'combinatorics', label: 'Combinatorics', keys: ['combinatorics'] },
  { id: 'geometry', label: 'Geometry', keys: ['geometry'] },
  { id: 'bitmask', label: 'Bitmask', keys: ['bitmask', 'bitmasks'] },
  { id: 'design', label: 'Design', keys: ['design'] },
  { id: 'data-stream', label: 'Data Stream', keys: ['data stream'] },
  { id: 'ordered-set', label: 'Ordered Set', keys: ['ordered set'] },
  { id: 'quickselect', label: 'Quickselect', keys: ['quickselect'] },
  { id: 'kadanes-algorithm', label: "Kadane's Algorithm", keys: ["kadane's algorithm", 'kadanes algorithm', 'kadane', 'maximum subarray'] },
  { id: 'kmp-algorithm', label: 'KMP Algorithm', keys: ['kmp', 'kmp algorithm', 'knuth morris pratt algorithm', 'knuth-morris-pratt algorithm'] },
];

const NICHE_KEY_TO_ID = new Map();
for (const def of NICHE_TOPIC_DEFS) {
  for (const key of def.keys) {
    const normalized = normalizeTagKey(key);
    if (!NICHE_KEY_TO_ID.has(normalized)) NICHE_KEY_TO_ID.set(normalized, def.id);
  }
}

/**
 * Build the full pattern index used by the Problems page.
 *
 * @returns {{
 *   categories: Array,
 *   categoryById: Map,
 *   metaById: Map,
 *   maxCount: number,
 *   total: number,
 *   nicheTopics: Array,
 *   nicheById: Map,
 * }}
 */
export function buildPatternIndex(problems = []) {
  const categories = CORE_CATEGORIES.map((def) => ({
    ...def,
    count: 0,
    difficulty: { Easy: 0, Medium: 0, Hard: 0, Unrated: 0 },
    problems: [],
  }));
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const metaById = new Map();

  const nicheEntries = new Map();
  for (const def of NICHE_TOPIC_DEFS) {
    nicheEntries.set(def.id, { id: def.id, label: def.label, count: 0, problems: new Set() });
  }
  const leftover = new Map();

  for (const problem of problems) {
    if (!problem) continue;
    const meta = getProblemPatternMeta(problem);
    metaById.set(problem.id, meta);

    const category = categoryById.get(meta.categoryId);
    if (category) {
      category.count += 1;
      category.problems.push(problem);
      const bucket = normalizeDifficultyBucket(problem.difficulty);
      category.difficulty[bucket] = (category.difficulty[bucket] || 0) + 1;
    }

    const seenNiche = new Set();
    for (const tag of meta.tags) {
      const nicheId = NICHE_KEY_TO_ID.get(tag.key);
      if (!nicheId || seenNiche.has(nicheId)) continue;
      const entry = nicheEntries.get(nicheId);
      if (!entry) continue;
      entry.count += 1;
      entry.problems.add(problem);
      seenNiche.add(nicheId);
    }

    for (const tag of meta.secondaryTags) {
      if (CORE_TAG_KEYS.has(tag.key)) continue;
      if (BROAD_UMBRELLA_KEYS.has(tag.key)) continue;
      if (NICHE_KEY_TO_ID.has(tag.key)) continue;
      let entry = leftover.get(tag.key);
      if (!entry) {
        entry = { id: `tag:${tag.key}`, label: tag.label, count: 0, problems: new Set() };
        leftover.set(tag.key, entry);
      }
      if (!entry.problems.has(problem)) {
        entry.count += 1;
        entry.problems.add(problem);
      }
    }
  }

  const maxCount = categories.reduce((max, category) => Math.max(max, category.count), 0);

  const nicheById = new Map();
  const nicheTopics = [];
  const addNiche = (entry) => {
    if (!entry || nicheById.has(entry.id)) return;
    nicheById.set(entry.id, entry);
    nicheTopics.push(entry);
  };

  for (const def of NICHE_TOPIC_DEFS) {
    const entry = nicheEntries.get(def.id);
    if (!entry) continue;
    // Only sub-patterns with at least one solved problem are surfaced; empty
    // aliases never create a zero-count card.
    if (entry.count > 0) addNiche(entry);
  }
  for (const entry of leftover.values()) addNiche(entry);

  nicheTopics.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return {
    categories,
    categoryById,
    metaById,
    maxCount,
    total: problems.length,
    nicheTopics,
    nicheById,
  };
}
