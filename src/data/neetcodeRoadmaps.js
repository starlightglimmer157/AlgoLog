/**
 * Local NeetCode roadmap data.
 *
 * The roadmap lives entirely in the bundle so the Study Tracker never has to
 * scrape neetcode.io (no CORS, no AI extraction, no network failure). Each item
 * keeps the LeetCode slug so planner matching can cross-reference synced solves
 * by slug as well as by title.
 */

const t = (title, slug, difficulty) => ({ title, slug, difficulty });

export const NEETCODE_150_TOPICS = [
  {
    topic: 'Arrays & Hashing',
    problems: [
      t('Contains Duplicate', 'contains-duplicate', 'Easy'),
      t('Valid Anagram', 'valid-anagram', 'Easy'),
      t('Two Sum', 'two-sum', 'Easy'),
      t('Group Anagrams', 'group-anagrams', 'Medium'),
      t('Top K Frequent Elements', 'top-k-frequent-elements', 'Medium'),
      t('Encode and Decode Strings', 'encode-and-decode-strings', 'Medium'),
      t('Product of Array Except Self', 'product-of-array-except-self', 'Medium'),
      t('Valid Sudoku', 'valid-sudoku', 'Medium'),
      t('Longest Consecutive Sequence', 'longest-consecutive-sequence', 'Medium'),
    ],
  },
  {
    topic: 'Two Pointers',
    problems: [
      t('Valid Palindrome', 'valid-palindrome', 'Easy'),
      t('Two Sum II - Input Array Is Sorted', 'two-sum-ii-input-array-is-sorted', 'Medium'),
      t('3Sum', '3sum', 'Medium'),
      t('Container With Most Water', 'container-with-most-water', 'Medium'),
      t('Trapping Rain Water', 'trapping-rain-water', 'Hard'),
    ],
  },
  {
    topic: 'Sliding Window',
    problems: [
      t('Best Time to Buy and Sell Stock', 'best-time-to-buy-and-sell-stock', 'Easy'),
      t('Longest Substring Without Repeating Characters', 'longest-substring-without-repeating-characters', 'Medium'),
      t('Longest Repeating Character Replacement', 'longest-repeating-character-replacement', 'Medium'),
      t('Permutation in String', 'permutation-in-string', 'Medium'),
      t('Minimum Window Substring', 'minimum-window-substring', 'Hard'),
      t('Sliding Window Maximum', 'sliding-window-maximum', 'Hard'),
    ],
  },
  {
    topic: 'Stack',
    problems: [
      t('Valid Parentheses', 'valid-parentheses', 'Easy'),
      t('Min Stack', 'min-stack', 'Medium'),
      t('Evaluate Reverse Polish Notation', 'evaluate-reverse-polish-notation', 'Medium'),
      t('Daily Temperatures', 'daily-temperatures', 'Medium'),
      t('Car Fleet', 'car-fleet', 'Medium'),
      t('Largest Rectangle in Histogram', 'largest-rectangle-in-histogram', 'Hard'),
      t('Generate Parentheses', 'generate-parentheses', 'Medium'),
    ],
  },
  {
    topic: 'Binary Search',
    problems: [
      t('Binary Search', 'binary-search', 'Easy'),
      t('Search a 2D Matrix', 'search-a-2d-matrix', 'Medium'),
      t('Koko Eating Bananas', 'koko-eating-bananas', 'Medium'),
      t('Find Minimum in Rotated Sorted Array', 'find-minimum-in-rotated-sorted-array', 'Medium'),
      t('Search in Rotated Sorted Array', 'search-in-rotated-sorted-array', 'Medium'),
      t('Time Based Key-Value Store', 'time-based-key-value-store', 'Medium'),
      t('Median of Two Sorted Arrays', 'median-of-two-sorted-arrays', 'Hard'),
    ],
  },
  {
    topic: 'Linked List',
    problems: [
      t('Reverse Linked List', 'reverse-linked-list', 'Easy'),
      t('Merge Two Sorted Lists', 'merge-two-sorted-lists', 'Easy'),
      t('Reorder List', 'reorder-list', 'Medium'),
      t('Remove Nth Node From End of List', 'remove-nth-node-from-end-of-list', 'Medium'),
      t('Copy List with Random Pointer', 'copy-list-with-random-pointer', 'Medium'),
      t('Add Two Numbers', 'add-two-numbers', 'Medium'),
      t('Linked List Cycle', 'linked-list-cycle', 'Easy'),
      t('Find the Duplicate Number', 'find-the-duplicate-number', 'Medium'),
      t('LRU Cache', 'lru-cache', 'Medium'),
      t('Merge K Sorted Lists', 'merge-k-sorted-lists', 'Hard'),
      t('Reverse Nodes in K-Group', 'reverse-nodes-in-k-group', 'Hard'),
    ],
  },
  {
    topic: 'Trees',
    problems: [
      t('Invert Binary Tree', 'invert-binary-tree', 'Easy'),
      t('Maximum Depth of Binary Tree', 'maximum-depth-of-binary-tree', 'Easy'),
      t('Diameter of Binary Tree', 'diameter-of-binary-tree', 'Easy'),
      t('Balanced Binary Tree', 'balanced-binary-tree', 'Easy'),
      t('Same Tree', 'same-tree', 'Easy'),
      t('Subtree of Another Tree', 'subtree-of-another-tree', 'Easy'),
      t('Lowest Common Ancestor of a Binary Search Tree', 'lowest-common-ancestor-of-a-binary-search-tree', 'Medium'),
      t('Binary Tree Level Order Traversal', 'binary-tree-level-order-traversal', 'Medium'),
      t('Binary Tree Right Side View', 'binary-tree-right-side-view', 'Medium'),
      t('Count Good Nodes in Binary Tree', 'count-good-nodes-in-binary-tree', 'Medium'),
      t('Validate Binary Search Tree', 'validate-binary-search-tree', 'Medium'),
      t('Kth Smallest Element in a BST', 'kth-smallest-element-in-a-bst', 'Medium'),
      t('Construct Binary Tree from Preorder and Inorder Traversal', 'construct-binary-tree-from-preorder-and-inorder-traversal', 'Medium'),
      t('Binary Tree Maximum Path Sum', 'binary-tree-maximum-path-sum', 'Hard'),
      t('Serialize and Deserialize Binary Tree', 'serialize-and-deserialize-binary-tree', 'Hard'),
    ],
  },
  {
    topic: 'Tries',
    problems: [
      t('Implement Trie (Prefix Tree)', 'implement-trie-prefix-tree', 'Medium'),
      t('Design Add and Search Words Data Structure', 'design-add-and-search-words-data-structure', 'Medium'),
      t('Word Search II', 'word-search-ii', 'Hard'),
    ],
  },
  {
    topic: 'Heap / Priority Queue',
    problems: [
      t('Kth Largest Element in a Stream', 'kth-largest-element-in-a-stream', 'Easy'),
      t('Last Stone Weight', 'last-stone-weight', 'Easy'),
      t('K Closest Points to Origin', 'k-closest-points-to-origin', 'Medium'),
      t('Kth Largest Element in an Array', 'kth-largest-element-in-an-array', 'Medium'),
      t('Task Scheduler', 'task-scheduler', 'Medium'),
      t('Design Twitter', 'design-twitter', 'Medium'),
      t('Find Median from Data Stream', 'find-median-from-data-stream', 'Hard'),
    ],
  },
  {
    topic: 'Backtracking',
    problems: [
      t('Subsets', 'subsets', 'Medium'),
      t('Combination Sum', 'combination-sum', 'Medium'),
      t('Permutations', 'permutations', 'Medium'),
      t('Subsets II', 'subsets-ii', 'Medium'),
      t('Combination Sum II', 'combination-sum-ii', 'Medium'),
      t('Word Search', 'word-search', 'Medium'),
      t('Palindrome Partitioning', 'palindrome-partitioning', 'Medium'),
      t('Letter Combinations of a Phone Number', 'letter-combinations-of-a-phone-number', 'Medium'),
      t('N-Queens', 'n-queens', 'Hard'),
    ],
  },
  {
    topic: 'Graphs',
    problems: [
      t('Number of Islands', 'number-of-islands', 'Medium'),
      t('Clone Graph', 'clone-graph', 'Medium'),
      t('Max Area of Island', 'max-area-of-island', 'Medium'),
      t('Pacific Atlantic Water Flow', 'pacific-atlantic-water-flow', 'Medium'),
      t('Surrounded Regions', 'surrounded-regions', 'Medium'),
      t('Rotting Oranges', 'rotting-oranges', 'Medium'),
      t('Walls and Gates', 'walls-and-gates', 'Medium'),
      t('Course Schedule', 'course-schedule', 'Medium'),
      t('Course Schedule II', 'course-schedule-ii', 'Medium'),
      t('Redundant Connection', 'redundant-connection', 'Medium'),
      t('Number of Connected Components in an Undirected Graph', 'number-of-connected-components-in-an-undirected-graph', 'Medium'),
      t('Graph Valid Tree', 'graph-valid-tree', 'Medium'),
      t('Word Ladder', 'word-ladder', 'Hard'),
    ],
  },
  {
    topic: 'Advanced Graphs',
    problems: [
      t('Reconstruct Itinerary', 'reconstruct-itinerary', 'Hard'),
      t('Min Cost to Connect All Points', 'min-cost-to-connect-all-points', 'Medium'),
      t('Network Delay Time', 'network-delay-time', 'Medium'),
      t('Swim in Rising Water', 'swim-in-rising-water', 'Hard'),
      t('Alien Dictionary', 'alien-dictionary', 'Hard'),
      t('Cheapest Flights Within K Stops', 'cheapest-flights-within-k-stops', 'Medium'),
    ],
  },
  {
    topic: '1-D Dynamic Programming',
    problems: [
      t('Climbing Stairs', 'climbing-stairs', 'Easy'),
      t('Min Cost Climbing Stairs', 'min-cost-climbing-stairs', 'Easy'),
      t('House Robber', 'house-robber', 'Medium'),
      t('House Robber II', 'house-robber-ii', 'Medium'),
      t('Longest Palindromic Substring', 'longest-palindromic-substring', 'Medium'),
      t('Palindromic Substrings', 'palindromic-substrings', 'Medium'),
      t('Decode Ways', 'decode-ways', 'Medium'),
      t('Coin Change', 'coin-change', 'Medium'),
      t('Maximum Product Subarray', 'maximum-product-subarray', 'Medium'),
      t('Word Break', 'word-break', 'Medium'),
      t('Longest Increasing Subsequence', 'longest-increasing-subsequence', 'Medium'),
      t('Partition Equal Subset Sum', 'partition-equal-subset-sum', 'Medium'),
    ],
  },
  {
    topic: '2-D Dynamic Programming',
    problems: [
      t('Unique Paths', 'unique-paths', 'Medium'),
      t('Longest Common Subsequence', 'longest-common-subsequence', 'Medium'),
      t('Best Time to Buy and Sell Stock with Cooldown', 'best-time-to-buy-and-sell-stock-with-cooldown', 'Medium'),
      t('Coin Change II', 'coin-change-ii', 'Medium'),
      t('Target Sum', 'target-sum', 'Medium'),
      t('Interleaving String', 'interleaving-string', 'Medium'),
      t('Longest Increasing Path in a Matrix', 'longest-increasing-path-in-a-matrix', 'Hard'),
      t('Distinct Subsequences', 'distinct-subsequences', 'Hard'),
      t('Edit Distance', 'edit-distance', 'Hard'),
      t('Burst Balloons', 'burst-balloons', 'Hard'),
      t('Regular Expression Matching', 'regular-expression-matching', 'Hard'),
    ],
  },
  {
    topic: 'Greedy',
    problems: [
      t('Maximum Subarray', 'maximum-subarray', 'Medium'),
      t('Jump Game', 'jump-game', 'Medium'),
      t('Jump Game II', 'jump-game-ii', 'Medium'),
      t('Gas Station', 'gas-station', 'Medium'),
      t('Hand of Straights', 'hand-of-straights', 'Medium'),
      t('Merge Triplets to Form Target Triplet', 'merge-triplets-to-form-target-triplet', 'Medium'),
      t('Partition Labels', 'partition-labels', 'Medium'),
      t('Valid Parenthesis String', 'valid-parenthesis-string', 'Medium'),
    ],
  },
  {
    topic: 'Intervals',
    problems: [
      t('Insert Interval', 'insert-interval', 'Medium'),
      t('Merge Intervals', 'merge-intervals', 'Medium'),
      t('Non-overlapping Intervals', 'non-overlapping-intervals', 'Medium'),
      t('Meeting Rooms', 'meeting-rooms', 'Easy'),
      t('Meeting Rooms II', 'meeting-rooms-ii', 'Medium'),
      t('Minimum Interval to Include Each Query', 'minimum-interval-to-include-each-query', 'Hard'),
    ],
  },
  {
    topic: 'Math & Geometry',
    problems: [
      t('Rotate Image', 'rotate-image', 'Medium'),
      t('Spiral Matrix', 'spiral-matrix', 'Medium'),
      t('Set Matrix Zeroes', 'set-matrix-zeroes', 'Medium'),
      t('Happy Number', 'happy-number', 'Easy'),
      t('Plus One', 'plus-one', 'Easy'),
      t('Pow(x, n)', 'powx-n', 'Medium'),
      t('Multiply Strings', 'multiply-strings', 'Medium'),
      t('Detect Squares', 'detect-squares', 'Medium'),
    ],
  },
  {
    topic: 'Bit Manipulation',
    problems: [
      t('Single Number', 'single-number', 'Easy'),
      t('Number of 1 Bits', 'number-of-1-bits', 'Easy'),
      t('Counting Bits', 'counting-bits', 'Easy'),
      t('Reverse Bits', 'reverse-bits', 'Easy'),
      t('Missing Number', 'missing-number', 'Easy'),
      t('Sum of Two Integers', 'sum-of-two-integers', 'Medium'),
      t('Reverse Integer', 'reverse-integer', 'Medium'),
    ],
  },
];

const EXTRA_250 = {
  'Arrays & Hashing': [
    t('Longest Common Prefix', 'longest-common-prefix', 'Easy'),
    t('Majority Element', 'majority-element', 'Easy'),
    t('Remove Duplicates from Sorted Array', 'remove-duplicates-from-sorted-array', 'Easy'),
    t('Remove Element', 'remove-element', 'Easy'),
    t('Merge Sorted Array', 'merge-sorted-array', 'Easy'),
    t('Sort Colors', 'sort-colors', 'Medium'),
    t('Subarray Sum Equals K', 'subarray-sum-equals-k', 'Medium'),
  ],
  'Two Pointers': [
    t('Valid Palindrome II', 'valid-palindrome-ii', 'Easy'),
    t('4Sum', '4sum', 'Medium'),
    t('3Sum Closest', '3sum-closest', 'Medium'),
    t('Boats to Save People', 'boats-to-save-people', 'Medium'),
  ],
  'Sliding Window': [
    t('Minimum Size Subarray Sum', 'minimum-size-subarray-sum', 'Medium'),
    t('Fruit Into Baskets', 'fruit-into-baskets', 'Medium'),
    t('Max Consecutive Ones III', 'max-consecutive-ones-iii', 'Medium'),
    t('Longest Subarray of 1s After Deleting One Element', 'longest-subarray-of-1s-after-deleting-one-element', 'Medium'),
  ],
  Stack: [
    t('Asteroid Collision', 'asteroid-collision', 'Medium'),
    t('Simplify Path', 'simplify-path', 'Medium'),
    t('Basic Calculator', 'basic-calculator', 'Hard'),
    t('Basic Calculator II', 'basic-calculator-ii', 'Medium'),
  ],
  'Binary Search': [
    t('Search Insert Position', 'search-insert-position', 'Easy'),
    t('First Bad Version', 'first-bad-version', 'Easy'),
    t('Find Peak Element', 'find-peak-element', 'Medium'),
    t('Kth Smallest Element in a Sorted Matrix', 'kth-smallest-element-in-a-sorted-matrix', 'Medium'),
    t('Split Array Largest Sum', 'split-array-largest-sum', 'Hard'),
    t('Capacity to Ship Packages Within D Days', 'capacity-to-ship-packages-within-d-days', 'Medium'),
  ],
  'Linked List': [
    t('Remove Duplicates from Sorted List', 'remove-duplicates-from-sorted-list', 'Easy'),
    t('Palindrome Linked List', 'palindrome-linked-list', 'Easy'),
    t('Intersection of Two Linked Lists', 'intersection-of-two-linked-lists', 'Easy'),
    t('Partition List', 'partition-list', 'Medium'),
    t('Swap Nodes in Pairs', 'swap-nodes-in-pairs', 'Medium'),
  ],
  Trees: [
    t('Binary Tree Inorder Traversal', 'binary-tree-inorder-traversal', 'Easy'),
    t('Binary Tree Preorder Traversal', 'binary-tree-preorder-traversal', 'Easy'),
    t('Binary Tree Postorder Traversal', 'binary-tree-postorder-traversal', 'Easy'),
    t('Path Sum', 'path-sum', 'Easy'),
    t('Path Sum II', 'path-sum-ii', 'Medium'),
    t('Sum Root to Leaf Numbers', 'sum-root-to-leaf-numbers', 'Medium'),
    t('Binary Tree Zigzag Level Order Traversal', 'binary-tree-zigzag-level-order-traversal', 'Medium'),
    t('Insert into a Binary Search Tree', 'insert-into-a-binary-search-tree', 'Medium'),
    t('Delete Node in a BST', 'delete-node-in-a-bst', 'Medium'),
    t('Flatten Binary Tree to Linked List', 'flatten-binary-tree-to-linked-list', 'Medium'),
  ],
  Tries: [
    t('Replace Words', 'replace-words', 'Medium'),
    t('Search Suggestions System', 'search-suggestions-system', 'Medium'),
  ],
  'Heap / Priority Queue': [
    t('The K Weakest Rows in a Matrix', 'the-k-weakest-rows-in-a-matrix', 'Easy'),
    t('Reorganize String', 'reorganize-string', 'Medium'),
    t('Maximum Frequency Stack', 'maximum-frequency-stack', 'Hard'),
    t('Find K Pairs with Smallest Sums', 'find-k-pairs-with-smallest-sums', 'Medium'),
    t('Furthest Building You Can Reach', 'furthest-building-you-can-reach', 'Medium'),
  ],
  Backtracking: [
    t('Combinations', 'combinations', 'Medium'),
    t('Combination Sum III', 'combination-sum-iii', 'Medium'),
    t('Permutations II', 'permutations-ii', 'Medium'),
    t('Letter Case Permutation', 'letter-case-permutation', 'Medium'),
    t('Matchsticks to Square', 'matchsticks-to-square', 'Medium'),
  ],
  Graphs: [
    t('Find if Path Exists in Graph', 'find-if-path-exists-in-graph', 'Easy'),
    t('Number of Provinces', 'number-of-provinces', 'Medium'),
    t('Is Graph Bipartite?', 'is-graph-bipartite', 'Medium'),
    t('Keys and Rooms', 'keys-and-rooms', 'Medium'),
    t('01 Matrix', '01-matrix', 'Medium'),
    t('Shortest Path in Binary Matrix', 'shortest-path-in-binary-matrix', 'Medium'),
    t('Accounts Merge', 'accounts-merge', 'Medium'),
    t('Evaluate Division', 'evaluate-division', 'Medium'),
    t('Most Stones Removed with Same Row or Column', 'most-stones-removed-with-same-row-or-column', 'Medium'),
    t('Number of Enclaves', 'number-of-enclaves', 'Medium'),
  ],
  'Advanced Graphs': [
    t('Path with Maximum Probability', 'path-with-maximum-probability', 'Medium'),
    t('Path With Minimum Effort', 'path-with-minimum-effort', 'Medium'),
    t('Critical Connections in a Network', 'critical-connections-in-a-network', 'Hard'),
    t('Find the City With the Smallest Number of Neighbors at a Threshold Distance', 'find-the-city-with-the-smallest-number-of-neighbors-at-a-threshold-distance', 'Medium'),
  ],
  '1-D Dynamic Programming': [
    t('Fibonacci Number', 'fibonacci-number', 'Easy'),
    t('N-th Tribonacci Number', 'n-th-tribonacci-number', 'Easy'),
    t('Delete and Earn', 'delete-and-earn', 'Medium'),
    t('Combination Sum IV', 'combination-sum-iv', 'Medium'),
    t('Perfect Squares', 'perfect-squares', 'Medium'),
    t('Integer Break', 'integer-break', 'Medium'),
    t('Number of Longest Increasing Subsequence', 'number-of-longest-increasing-subsequence', 'Medium'),
    t('Best Time to Buy and Sell Stock with Transaction Fee', 'best-time-to-buy-and-sell-stock-with-transaction-fee', 'Medium'),
  ],
  '2-D Dynamic Programming': [
    t('Unique Paths II', 'unique-paths-ii', 'Medium'),
    t('Minimum Path Sum', 'minimum-path-sum', 'Medium'),
    t('Triangle', 'triangle', 'Medium'),
    t('Longest Palindromic Subsequence', 'longest-palindromic-subsequence', 'Medium'),
    t('Best Time to Buy and Sell Stock III', 'best-time-to-buy-and-sell-stock-iii', 'Hard'),
    t('Best Time to Buy and Sell Stock IV', 'best-time-to-buy-and-sell-stock-iv', 'Hard'),
    t('Count Square Submatrices with All Ones', 'count-square-submatrices-with-all-ones', 'Medium'),
  ],
  Greedy: [
    t('Assign Cookies', 'assign-cookies', 'Easy'),
    t('Lemonade Change', 'lemonade-change', 'Easy'),
    t('Best Time to Buy and Sell Stock II', 'best-time-to-buy-and-sell-stock-ii', 'Medium'),
    t('Candy', 'candy', 'Hard'),
    t('Wiggle Subsequence', 'wiggle-subsequence', 'Medium'),
    t('Maximum Units on a Truck', 'maximum-units-on-a-truck', 'Easy'),
  ],
  Intervals: [
    t('Remove Covered Intervals', 'remove-covered-intervals', 'Medium'),
    t('Car Pooling', 'car-pooling', 'Medium'),
    t('My Calendar I', 'my-calendar-i', 'Medium'),
    t('My Calendar II', 'my-calendar-ii', 'Medium'),
  ],
  'Math & Geometry': [
    t('Sqrt(x)', 'sqrtx', 'Easy'),
    t('Excel Sheet Column Number', 'excel-sheet-column-number', 'Easy'),
    t('Excel Sheet Column Title', 'excel-sheet-column-title', 'Easy'),
    t('Integer to Roman', 'integer-to-roman', 'Medium'),
    t('Roman to Integer', 'roman-to-integer', 'Easy'),
    t('Fraction to Recurring Decimal', 'fraction-to-recurring-decimal', 'Medium'),
  ],
  'Bit Manipulation': [
    t('Single Number II', 'single-number-ii', 'Medium'),
    t('Single Number III', 'single-number-iii', 'Medium'),
    t('Bitwise AND of Numbers Range', 'bitwise-and-of-numbers-range', 'Medium'),
  ],
};

function withExtras(topics) {
  return topics.map((group) => ({
    topic: group.topic,
    problems: [...group.problems, ...(EXTRA_250[group.topic] || [])],
  }));
}

export const NEETCODE_150 = {
  id: 'neetcode-150',
  name: 'NeetCode 150',
  topics: NEETCODE_150_TOPICS,
};

export const NEETCODE_250 = {
  id: 'neetcode-250',
  name: 'NeetCode 250',
  topics: withExtras(NEETCODE_150_TOPICS),
};

export const NEETCODE_ROADMAPS = {
  150: NEETCODE_150,
  250: NEETCODE_250,
};

export const NEETCODE_OPTIONS = [
  { id: '150', label: 'NeetCode 150', description: 'Core interview patterns' },
  { id: '250', label: 'NeetCode 250', description: '150 plus extended practice' },
];

export function getNeetCodeRoadmap(variant = '150') {
  return NEETCODE_ROADMAPS[String(variant)] || NEETCODE_ROADMAPS['150'];
}

export function buildNeetCodePlan(variant = '150') {
  const roadmap = getNeetCodeRoadmap(variant);
  const items = [];
  for (const group of roadmap.topics) {
    for (const problem of group.problems) {
      items.push({
        id: `pl-neetcode-${problem.slug}`,
        title: problem.title,
        platform: 'LeetCode',
        topic: group.topic,
        difficulty: problem.difficulty,
        number: '',
        url: `https://leetcode.com/problems/${problem.slug}/`,
        completedAt: null,
        matchedProblemId: null,
      });
    }
  }
  return {
    name: roadmap.name,
    source: `NeetCode ${roadmap.id.endsWith('250') ? '250' : '150'} · local roadmap`,
    items,
  };
}

/** Detect a NeetCode roadmap variant from a pasted URL. */
export function detectNeetCodeRoadmap(url) {
  const text = String(url || '').toLowerCase();
  if (!text.includes('neetcode.io')) return null;
  if (text.includes('250')) return '250';
  if (text.includes('150')) return '150';
  if (text.includes('roadmap') || text.includes('practice')) return '150';
  return null;
}
