/**
 * Deterministic curated starter bank across all 16 core categories on both
 * LeetCode and Codeforces. Used immediately on first render before AI responds
 * and as a resilient fallback if all remote providers are temporarily busy.
 */
export const CURATED_STARTER_PROBLEMS = [
  // Arrays & Hashing
  { title: 'Group Anagrams', platform: 'LeetCode', problemId: 'LC 49', url: 'https://leetcode.com/problems/group-anagrams/', difficulty: 'Medium', primaryCategory: 'Arrays & Hashing', subPattern: 'Frequency Key', step: 'Warmup', reason: 'Canonical hash-key grouping pattern for string equivalence.' },
  { title: 'Top K Frequent Elements', platform: 'LeetCode', problemId: 'LC 347', url: 'https://leetcode.com/problems/top-k-frequent-elements/', difficulty: 'Medium', primaryCategory: 'Arrays & Hashing', subPattern: 'Bucket Sort', step: 'Core Pattern', reason: 'Linear-time frequency bucketing without full sorting.' },
  { title: 'Product of Array Except Self', platform: 'LeetCode', problemId: 'LC 238', url: 'https://leetcode.com/problems/product-of-array-except-self/', difficulty: 'Medium', primaryCategory: 'Arrays & Hashing', subPattern: 'Prefix & Suffix', step: 'Core Pattern', reason: 'Builds O(1)-space prefix and suffix accumulation.' },
  { title: 'Longest Consecutive Sequence', platform: 'LeetCode', problemId: 'LC 128', url: 'https://leetcode.com/problems/longest-consecutive-sequence/', difficulty: 'Medium', primaryCategory: 'Arrays & Hashing', subPattern: 'Hash Set Bounds', step: 'Stretch', reason: 'O(n) sequence starts using O(1) hash lookups.' },
  { title: 'Registration System', platform: 'Codeforces', problemId: 'CF 4C', url: 'https://codeforces.com/problemset/problem/4/C', difficulty: '1300', primaryCategory: 'Arrays & Hashing', subPattern: 'Hash Map Counting', step: 'Warmup', reason: 'Classic frequency map deduplication on Codeforces.' },
  { title: 'Good Subarrays', platform: 'Codeforces', problemId: 'CF 1398C', url: 'https://codeforces.com/problemset/problem/1398/C', difficulty: '1600', primaryCategory: 'Arrays & Hashing', subPattern: 'Prefix Sum Map', step: 'Stretch', reason: 'Transforms subarray sum-length equality into prefix counting.' },

  // Two Pointers
  { title: '3Sum', platform: 'LeetCode', problemId: 'LC 15', url: 'https://leetcode.com/problems/3sum/', difficulty: 'Medium', primaryCategory: 'Two Pointers', subPattern: 'Sorted Two Sum', step: 'Core Pattern', reason: 'Anchor + sorted two-pointer sweep with duplicate skipping.' },
  { title: 'Container With Most Water', platform: 'LeetCode', problemId: 'LC 11', url: 'https://leetcode.com/problems/container-with-most-water/', difficulty: 'Medium', primaryCategory: 'Two Pointers', subPattern: 'Greedy Shrink', step: 'Warmup', reason: 'Proves why advancing the shorter boundary never misses optimal.' },
  { title: 'Trapping Rain Water', platform: 'LeetCode', problemId: 'LC 42', url: 'https://leetcode.com/problems/trapping-rain-water/', difficulty: 'Hard', primaryCategory: 'Two Pointers', subPattern: 'Prefix-Suffix Bounds', step: 'Stretch', reason: 'O(1)-space two-pointer invariant tracking left/right max.' },
  { title: 'Books', platform: 'Codeforces', problemId: 'CF 279B', url: 'https://codeforces.com/problemset/problem/279/B', difficulty: '1400', primaryCategory: 'Two Pointers', subPattern: 'Monotone Window', step: 'Core Pattern', reason: 'Clean two-pointer subarray expansion under a time budget.' },

  // Sliding Window
  { title: 'Longest Substring Without Repeating Characters', platform: 'LeetCode', problemId: 'LC 3', url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/', difficulty: 'Medium', primaryCategory: 'Sliding Window', subPattern: 'Variable Window', step: 'Warmup', reason: 'Core variable-size window with last-seen index jump.' },
  { title: 'Longest Repeating Character Replacement', platform: 'LeetCode', problemId: 'LC 424', url: 'https://leetcode.com/problems/longest-repeating-character-replacement/', difficulty: 'Medium', primaryCategory: 'Sliding Window', subPattern: 'Max Frequency Window', step: 'Core Pattern', reason: 'Maintains non-shrinking max window validity in O(n).' },
  { title: 'Minimum Window Substring', platform: 'LeetCode', problemId: 'LC 76', url: 'https://leetcode.com/problems/minimum-window-substring/', difficulty: 'Hard', primaryCategory: 'Sliding Window', subPattern: 'Need-Have Counter', step: 'Stretch', reason: 'Master exact character-satisfaction window contraction.' },
  { title: 'Kefa and Company', platform: 'Codeforces', problemId: 'CF 580B', url: 'https://codeforces.com/problemset/problem/580/B', difficulty: '1500', primaryCategory: 'Sliding Window', subPattern: 'Sorted Value Window', step: 'Core Pattern', reason: 'Sort by key then slide window over bounded difference.' },

  // Binary Search
  { title: 'Koko Eating Bananas', platform: 'LeetCode', problemId: 'LC 875', url: 'https://leetcode.com/problems/koko-eating-bananas/', difficulty: 'Medium', primaryCategory: 'Binary Search', subPattern: 'Binary Search on Answer', step: 'Warmup', reason: 'Classic monotonic feasibility predicate over answer space.' },
  { title: 'Search in Rotated Sorted Array', platform: 'LeetCode', problemId: 'LC 33', url: 'https://leetcode.com/problems/search-in-rotated-sorted-array/', difficulty: 'Medium', primaryCategory: 'Binary Search', subPattern: 'Half-Sorted Check', step: 'Core Pattern', reason: 'Identify which half is sorted at every midpoint.' },
  { title: 'Median of Two Sorted Arrays', platform: 'LeetCode', problemId: 'LC 4', url: 'https://leetcode.com/problems/median-of-two-sorted-arrays/', difficulty: 'Hard', primaryCategory: 'Binary Search', subPattern: 'Partition Binary Search', step: 'Stretch', reason: 'Logarithmic partition invariant across two sorted arrays.' },
  { title: 'Building an Aquarium', platform: 'Codeforces', problemId: 'CF 1873E', url: 'https://codeforces.com/problemset/problem/1873/E', difficulty: '1100', primaryCategory: 'Binary Search', subPattern: 'Monotone Height Search', step: 'Core Pattern', reason: 'Clean binary search on water height with O(n) check.' },

  // Linked List
  { title: 'Reorder List', platform: 'LeetCode', problemId: 'LC 143', url: 'https://leetcode.com/problems/reorder-list/', difficulty: 'Medium', primaryCategory: 'Linked List', subPattern: 'Mid + Reverse + Merge', step: 'Core Pattern', reason: 'Combines fast/slow midpoint, in-place reversal, and zip merge.' },
  { title: 'LRU Cache', platform: 'LeetCode', problemId: 'LC 146', url: 'https://leetcode.com/problems/lru-cache/', difficulty: 'Medium', primaryCategory: 'Linked List', subPattern: 'Doubly Linked + Map', step: 'Core Pattern', reason: 'O(1) get and put using sentinel doubly linked list.' },
  { title: 'Merge k Sorted Lists', platform: 'LeetCode', problemId: 'LC 23', url: 'https://leetcode.com/problems/merge-k-sorted-lists/', difficulty: 'Hard', primaryCategory: 'Linked List', subPattern: 'Divide & Conquer Merge', step: 'Stretch', reason: 'Pairwise list merging in O(N log k) time.' },

  // Stack
  { title: 'Daily Temperatures', platform: 'LeetCode', problemId: 'LC 739', url: 'https://leetcode.com/problems/daily-temperatures/', difficulty: 'Medium', primaryCategory: 'Stack', subPattern: 'Monotonic Stack', step: 'Warmup', reason: 'Foundational decreasing stack for next-greater element.' },
  { title: 'Evaluate Reverse Polish Notation', platform: 'LeetCode', problemId: 'LC 150', url: 'https://leetcode.com/problems/evaluate-reverse-polish-notation/', difficulty: 'Medium', primaryCategory: 'Stack', subPattern: 'Expression Stack', step: 'Core Pattern', reason: 'Clean operand stack evaluation with integer truncation.' },
  { title: 'Largest Rectangle in Histogram', platform: 'LeetCode', problemId: 'LC 84', url: 'https://leetcode.com/problems/largest-rectangle-in-histogram/', difficulty: 'Hard', primaryCategory: 'Stack', subPattern: 'Monotonic Bounds', step: 'Stretch', reason: 'Single-pass width-extension invariant on increasing stack.' },
  { title: 'Alternating Current', platform: 'Codeforces', problemId: 'CF 343B', url: 'https://codeforces.com/problemset/problem/343/B', difficulty: '1400', primaryCategory: 'Stack', subPattern: 'Pair Cancellation', step: 'Core Pattern', reason: 'Adjacent symbol cancellation via stack parity.' },

  // Trees
  { title: 'Lowest Common Ancestor of a Binary Search Tree', platform: 'LeetCode', problemId: 'LC 235', url: 'https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-search-tree/', difficulty: 'Medium', primaryCategory: 'Trees', subPattern: 'BST Split Point', step: 'Warmup', reason: 'Uses BST ordering invariant to locate split in O(h).' },
  { title: 'Binary Tree Level Order Traversal', platform: 'LeetCode', problemId: 'LC 102', url: 'https://leetcode.com/problems/binary-tree-level-order-traversal/', difficulty: 'Medium', primaryCategory: 'Trees', subPattern: 'BFS Queue', step: 'Core Pattern', reason: 'Level-by-level breadth-first tree traversal.' },
  { title: 'Binary Tree Maximum Path Sum', platform: 'LeetCode', problemId: 'LC 124', url: 'https://leetcode.com/problems/binary-tree-maximum-path-sum/', difficulty: 'Hard', primaryCategory: 'Trees', subPattern: 'Post-Order Gain', step: 'Stretch', reason: 'Separates upward branch return from global split-path max.' },
  { title: 'Subordinates', platform: 'Codeforces', problemId: 'CF 1336A', url: 'https://codeforces.com/problemset/problem/1336/A', difficulty: '1600', primaryCategory: 'Trees', subPattern: 'Tree Depth & Subtree', step: 'Stretch', reason: 'Combines subtree sizes and depths in rooted DFS.' },

  // Tries
  { title: 'Implement Trie (Prefix Tree)', platform: 'LeetCode', problemId: 'LC 208', url: 'https://leetcode.com/problems/implement-trie-prefix-tree/', difficulty: 'Medium', primaryCategory: 'Tries', subPattern: 'Prefix Tree', step: 'Warmup', reason: 'Core 26-branch trie node insertion and prefix search.' },
  { title: 'Design Add and Search Words Data Structure', platform: 'LeetCode', problemId: 'LC 211', url: 'https://leetcode.com/problems/design-add-and-search-words-data-structure/', difficulty: 'Medium', primaryCategory: 'Tries', subPattern: 'Wildcard Trie DFS', step: 'Core Pattern', reason: 'Backtracking DFS over trie children on wildcard dots.' },
  { title: 'Word Search II', platform: 'LeetCode', problemId: 'LC 212', url: 'https://leetcode.com/problems/word-search-ii/', difficulty: 'Hard', primaryCategory: 'Tries', subPattern: 'Trie + Grid Prune', step: 'Stretch', reason: 'Prunes grid DFS early using a shared dictionary trie.' },
  { title: 'Vasiliy\'s Multiset', platform: 'Codeforces', problemId: 'CF 706D', url: 'https://codeforces.com/problemset/problem/706/D', difficulty: '1800', primaryCategory: 'Tries', subPattern: 'Binary Bit Trie', step: 'Stretch', reason: 'Classic bitwise trie for maximum XOR queries.' },

  // Backtracking
  { title: 'Subsets', platform: 'LeetCode', problemId: 'LC 78', url: 'https://leetcode.com/problems/subsets/', difficulty: 'Medium', primaryCategory: 'Backtracking', subPattern: 'Include / Exclude DFS', step: 'Warmup', reason: 'Foundational decision-tree recursion over indices.' },
  { title: 'Combination Sum', platform: 'LeetCode', problemId: 'LC 39', url: 'https://leetcode.com/problems/combination-sum/', difficulty: 'Medium', primaryCategory: 'Backtracking', subPattern: 'Bounded Reuse DFS', step: 'Core Pattern', reason: 'Explore sorted candidates without duplicate combinations.' },
  { title: 'N-Queens', platform: 'LeetCode', problemId: 'LC 51', url: 'https://leetcode.com/problems/n-queens/', difficulty: 'Hard', primaryCategory: 'Backtracking', subPattern: 'Diagonal Sets', step: 'Stretch', reason: 'Track column and diagonal conflicts in O(1) per placement.' },

  // Heap / Priority Queue
  { title: 'Kth Largest Element in an Array', platform: 'LeetCode', problemId: 'LC 215', url: 'https://leetcode.com/problems/kth-largest-element-in-an-array/', difficulty: 'Medium', primaryCategory: 'Heap / Priority Queue', subPattern: 'Min-Heap Size K', step: 'Warmup', reason: 'Maintains top-k candidates in O(n log k) time.' },
  { title: 'Task Scheduler', platform: 'LeetCode', problemId: 'LC 621', url: 'https://leetcode.com/problems/task-scheduler/', difficulty: 'Medium', primaryCategory: 'Heap / Priority Queue', subPattern: 'Cooldown Max-Heap', step: 'Core Pattern', reason: 'Schedule highest-frequency tasks with cooldown queue.' },
  { title: 'Find Median from Data Stream', platform: 'LeetCode', problemId: 'LC 295', url: 'https://leetcode.com/problems/find-median-from-data-stream/', difficulty: 'Hard', primaryCategory: 'Heap / Priority Queue', subPattern: 'Two Heaps', step: 'Stretch', reason: 'Balanced max-heap and min-heap for O(log n) median.' },
  { title: 'Potions (Hard Version)', platform: 'Codeforces', problemId: 'CF 1526C2', url: 'https://codeforces.com/problemset/problem/1526/C2', difficulty: '1600', primaryCategory: 'Heap / Priority Queue', subPattern: 'Greedy Regret Heap', step: 'Stretch', reason: 'Undo worst negative choice via min-heap when health < 0.' },

  // Graphs
  { title: 'Number of Islands', platform: 'LeetCode', problemId: 'LC 200', url: 'https://leetcode.com/problems/number-of-islands/', difficulty: 'Medium', primaryCategory: 'Graphs', subPattern: 'Grid Flood Fill', step: 'Warmup', reason: 'Essential connected-components traversal on a 2D grid.' },
  { title: 'Course Schedule', platform: 'LeetCode', problemId: 'LC 207', url: 'https://leetcode.com/problems/course-schedule/', difficulty: 'Medium', primaryCategory: 'Graphs', subPattern: 'Topological Sort', step: 'Core Pattern', reason: 'Cycle detection via Kahn\'s in-degree BFS or 3-color DFS.' },
  { title: 'Network Delay Time', platform: 'LeetCode', problemId: 'LC 743', url: 'https://leetcode.com/problems/network-delay-time/', difficulty: 'Medium', primaryCategory: 'Graphs', subPattern: 'Dijkstra Shortest Path', step: 'Core Pattern', reason: 'Single-source shortest paths with min-heap relaxation.' },
  { title: 'Two Buttons', platform: 'Codeforces', problemId: 'CF 520B', url: 'https://codeforces.com/problemset/problem/520/B', difficulty: '1400', primaryCategory: 'Graphs', subPattern: 'State-Space BFS', step: 'Core Pattern', reason: 'Minimum-steps state graph traversal via BFS.' },
  { title: 'Dijkstra?', platform: 'Codeforces', problemId: 'CF 20C', url: 'https://codeforces.com/problemset/problem/20/C', difficulty: '1900', primaryCategory: 'Graphs', subPattern: 'Path Reconstruction', step: 'Stretch', reason: 'Weighted shortest path with parent pointer backtracking.' },

  // Dynamic Programming
  { title: 'House Robber', platform: 'LeetCode', problemId: 'LC 198', url: 'https://leetcode.com/problems/house-robber/', difficulty: 'Medium', primaryCategory: 'Dynamic Programming', subPattern: '1D Rolling DP', step: 'Warmup', reason: 'Clean take-or-skip recurrence in O(1) space.' },
  { title: 'Coin Change', platform: 'LeetCode', problemId: 'LC 322', url: 'https://leetcode.com/problems/coin-change/', difficulty: 'Medium', primaryCategory: 'Dynamic Programming', subPattern: 'Unbounded Knapsack', step: 'Core Pattern', reason: 'Bottom-up minimum-coins state transition.' },
  { title: 'Longest Increasing Subsequence', platform: 'LeetCode', problemId: 'LC 300', url: 'https://leetcode.com/problems/longest-increasing-subsequence/', difficulty: 'Medium', primaryCategory: 'Dynamic Programming', subPattern: 'Patience Sorting', step: 'Core Pattern', reason: 'Bridge from O(n^2) DP to O(n log n) tails binary search.' },
  { title: 'Edit Distance', platform: 'LeetCode', problemId: 'LC 72', url: 'https://leetcode.com/problems/edit-distance/', difficulty: 'Medium', primaryCategory: 'Dynamic Programming', subPattern: '2D String DP', step: 'Stretch', reason: 'Classic 2D prefix alignment recurrence.' },
  { title: 'Boredom', platform: 'Codeforces', problemId: 'CF 455A', url: 'https://codeforces.com/problemset/problem/455/A', difficulty: '1500', primaryCategory: 'Dynamic Programming', subPattern: 'Frequency Take-Skip', step: 'Core Pattern', reason: 'Reduces value selection to House Robber on frequencies.' },

  // Greedy
  { title: 'Jump Game', platform: 'LeetCode', problemId: 'LC 55', url: 'https://leetcode.com/problems/jump-game/', difficulty: 'Medium', primaryCategory: 'Greedy', subPattern: 'Reachability Horizon', step: 'Warmup', reason: 'Track furthest reachable index in a single pass.' },
  { title: 'Gas Station', platform: 'LeetCode', problemId: 'LC 134', url: 'https://leetcode.com/problems/gas-station/', difficulty: 'Medium', primaryCategory: 'Greedy', subPattern: 'Reset on Deficit', step: 'Core Pattern', reason: 'Reset candidate start whenever running tank drops below zero.' },
  { title: 'BerSU Ball', platform: 'Codeforces', problemId: 'CF 489B', url: 'https://codeforces.com/problemset/problem/489/B', difficulty: '1200', primaryCategory: 'Greedy', subPattern: 'Sorted Matching', step: 'Core Pattern', reason: 'Greedy bipartite pairing after sorting both arrays.' },

  // Intervals
  { title: 'Merge Intervals', platform: 'LeetCode', problemId: 'LC 56', url: 'https://leetcode.com/problems/merge-intervals/', difficulty: 'Medium', primaryCategory: 'Intervals', subPattern: 'Sort & Merge', step: 'Warmup', reason: 'Sort by start time and coalesce overlapping ranges.' },
  { title: 'Non-overlapping Intervals', platform: 'LeetCode', problemId: 'LC 435', url: 'https://leetcode.com/problems/non-overlapping-intervals/', difficulty: 'Medium', primaryCategory: 'Intervals', subPattern: 'Earliest End Greedy', step: 'Core Pattern', reason: 'Keep intervals that finish earliest to minimize removals.' },
  { title: 'Meeting Rooms II', platform: 'LeetCode', problemId: 'LC 253', url: 'https://leetcode.com/problems/meeting-rooms-ii/', difficulty: 'Medium', primaryCategory: 'Intervals', subPattern: 'Sweep Line', step: 'Stretch', reason: 'Track peak concurrent overlap via sorted endpoints.' },

  // Math & Geometry
  { title: 'Rotate Image', platform: 'LeetCode', problemId: 'LC 48', url: 'https://leetcode.com/problems/rotate-image/', difficulty: 'Medium', primaryCategory: 'Math & Geometry', subPattern: 'Transpose & Reverse', step: 'Warmup', reason: 'In-place 90-degree matrix rotation via transpose + row flip.' },
  { title: 'Pow(x, n)', platform: 'LeetCode', problemId: 'LC 50', url: 'https://leetcode.com/problems/powx-n/', difficulty: 'Medium', primaryCategory: 'Math & Geometry', subPattern: 'Binary Exponentiation', step: 'Core Pattern', reason: 'Logarithmic squaring with negative exponent handling.' },
  { title: 'T-primes', platform: 'Codeforces', problemId: 'CF 230B', url: 'https://codeforces.com/problemset/problem/230/B', difficulty: '1300', primaryCategory: 'Math & Geometry', subPattern: 'Sieve of Eratosthenes', step: 'Core Pattern', reason: 'Numbers with 3 divisors are exact squares of primes.' },

  // Bit Manipulation
  { title: 'Single Number', platform: 'LeetCode', problemId: 'LC 136', url: 'https://leetcode.com/problems/single-number/', difficulty: 'Easy', primaryCategory: 'Bit Manipulation', subPattern: 'XOR Cancellation', step: 'Warmup', reason: 'Self-inverse XOR property isolates the unique element.' },
  { title: 'Counting Bits', platform: 'LeetCode', problemId: 'LC 338', url: 'https://leetcode.com/problems/counting-bits/', difficulty: 'Easy', primaryCategory: 'Bit Manipulation', subPattern: 'Bit DP', step: 'Core Pattern', reason: 'Derive popcount from i >> 1 and lowest bit in O(n).' },
  { title: 'Raising Bacteria', platform: 'Codeforces', problemId: 'CF 579A', url: 'https://codeforces.com/problemset/problem/579/A', difficulty: '1000', primaryCategory: 'Bit Manipulation', subPattern: 'Popcount Binary', step: 'Core Pattern', reason: 'Minimum additions equal the number of set bits in x.' },
];
