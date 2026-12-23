export const SAMPLE_MOCK_PAPER = {
  name: "CS & IT Mock-1",
  exam: "SSC IMD Paper 2",
  durationMinutes: 20,
  marking: {
    correct: 1,
    wrong: -0.25,
    unattempted: 0,
  },
  questions: [
    {
      id: 1,
      question:
        "A system uses 32-bit virtual addresses and a page size of 4 KB. How many entries are in a single-level page table per process?",
      options: {
        A: "2^12",
        B: "2^20",
        C: "2^24",
        D: "2^10",
      },
      correct_answer: "B",
      category: "Operating Systems",
      topic: "Paging",
      explanation:
        "Page size 4 KB = 2^12 bytes, so the page offset uses 12 bits. Remaining virtual page number bits = 32 - 12 = 20 bits, giving 2^20 entries.",
    },
    {
      id: 2,
      question:
        "Which page replacement algorithm suffers from Belady's anomaly?",
      options: {
        A: "LRU",
        B: "Optimal",
        C: "FIFO",
        D: "LFU (stack variant)",
      },
      correct_answer: "C",
      category: "Operating Systems",
      topic: "Paging",
      explanation:
        "FIFO is not a stack algorithm, so increasing the number of page frames can increase the number of page faults.",
    },
    {
      id: 3,
      question:
        "In demand paging, if the page fault rate is p, memory access time is M, and page fault service time is S, what is the Effective Access Time (EAT)?",
      options: {
        A: "(1 - p) * M + p * S",
        B: "p * M + (1 - p) * S",
        C: "M + p * S",
        D: "(1 - p) * S + M",
      },
      correct_answer: "A",
      category: "Operating Systems",
      topic: "Paging",
      explanation: "",
    },
    {
      id: 4,
      question:
        "What is the output of the following C program?\n\n#include <stdio.h>\nint main() {\n    int a[] = {10, 20, 30, 40};\n    int *p = a;\n    printf(\"%d\", *(p + 2));\n    return 0;\n}",
      options: {
        A: "10",
        B: "20",
        C: "30",
        D: "40",
      },
      correct_answer: "C",
      category: "Programming & DS",
      topic: "Pointers & Arrays",
      explanation: "p points to a[0], so p + 2 points to a[2] which holds 30.",
    },
    {
      id: 5,
      question:
        "What is the worst-case time complexity of searching for a key in a balanced Binary Search Tree (AVL tree) with n nodes?",
      options: {
        A: "O(1)",
        B: "O(log n)",
        C: "O(n)",
        D: "O(n log n)",
      },
      correct_answer: "B",
      category: "Programming & DS",
      topic: "Trees",
      explanation: "AVL trees maintain height O(log n), guaranteeing O(log n) lookup.",
    },
    {
      id: 6,
      question:
        "Consider the Python snippet below. What does it print?\n\ndef f(x, acc=[]):\n    acc.append(x)\n    return acc\n\nprint(f(1))\nprint(f(2))",
      options: {
        A: "[1] then [2]",
        B: "[1] then [1, 2]",
        C: "[1, 2] then [1, 2]",
        D: "TypeError",
      },
      correct_answer: "B",
      category: "Programming & DS",
      explanation:
        "Default mutable arguments are evaluated once at function definition time, so acc persists across calls.",
    },
    {
      id: 7,
      question:
        "In TCP, which flag combination is sent by the server in the second step of the three-way handshake?",
      options: {
        A: "SYN",
        B: "ACK",
        C: "SYN + ACK",
        D: "FIN + ACK",
      },
      correct_answer: "C",
      category: "Computer Networks",
      topic: "TCP/UDP",
      explanation: "The server replies with SYN+ACK to acknowledge the client's SYN and send its own sequence number.",
    },
    {
      id: 8,
      question:
        "Which subnet mask corresponds to CIDR prefix /26?",
      options: {
        A: "255.255.255.128",
        B: "255.255.255.192",
        C: "255.255.255.224",
        D: "255.255.255.240",
      },
      correct_answer: "B",
      category: "Computer Networks",
      topic: "Subnetting",
      explanation: "/26 leaves 2 host-octet bits for the network mask: 128 + 64 = 192.",
    },
    {
      id: 9,
      question:
        "In IPv4, how many usable host addresses exist in a /26 subnet?",
      options: {
        A: "64",
        B: "62",
        C: "30",
        D: "126",
      },
      correct_answer: "B",
      category: "Computer Networks",
      topic: "Subnetting",
      explanation: "2^(32-26) - 2 = 64 - 2 = 62 usable host addresses.",
    },
    {
      id: 10,
      question:
        "A /26 subnet uses 6 bits for the host portion. Which address is the broadcast address of 192.168.10.64/26?",
      options: {
        A: "192.168.10.126",
        B: "192.168.10.127",
        C: "192.168.10.128",
        D: "192.168.10.255",
      },
      correct_answer: "B",
      category: "Computer Networks",
      topic: "Subnetting",
      explanation: "Block size is 64 (64..127), so 192.168.10.127 is the broadcast address.",
    },
    {
      id: 11,
      question:
        "Which normal form removes transitive functional dependencies of non-prime attributes on a candidate key?",
      options: {
        A: "1NF",
        B: "2NF",
        C: "3NF",
        D: "BCNF",
      },
      correct_answer: "C",
      category: "DBMS",
      topic: "Normalization",
      explanation: "3NF eliminates transitive dependencies of non-prime attributes on candidate keys.",
    },
    {
      id: 12,
      question:
        "What does the following SQL query return?\n\nSELECT COUNT(*)\nFROM employees\nWHERE department IS NULL;",
      options: {
        A: "Count of employees whose department column has a NULL value",
        B: "Count of all rows excluding NULLs",
        C: "Always 0 because NULL cannot be compared",
        D: "Syntax error",
      },
      correct_answer: "A",
      category: "DBMS",
      topic: "SQL",
      explanation: "IS NULL properly matches NULL values and COUNT(*) counts matching rows.",
    },
  ],
};

export const SAMPLE_PAST_ATTEMPT = {
  ...SAMPLE_MOCK_PAPER,
  attemptNumber: 1,
  finishedAt: "2026-12-20T11:30:00.000Z",
  answers: {
    "1": "B",
    "2": "A",
    "3": "A",
    "4": "C",
    "5": "B",
    "6": "A",
    "7": "C",
    "8": "A",
    "9": "A",
    "10": "C",
    "11": "C",
    "12": "A",
  },
};
