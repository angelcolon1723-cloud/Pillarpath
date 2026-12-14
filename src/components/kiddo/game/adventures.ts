export type Adventure = {
  world: string;
  district?: number;
  question: string;
  choices: string[];
  correct: number;
  explanation: string;
};
export const adventures: Adventure[] = [
  {
    world: "Chore Village",
    district: 0,
    question:
      "You have 15 minutes before leaving. A plant needs water and your toys need putting away. What is a useful plan?",
    choices: [
      "Water the plant, then put away the toys",
      "Start a new game",
      "Hide the toys under a blanket",
    ],
    correct: 0,
    explanation: "Small tasks become manageable when you put them in a sensible order.",
  },
  {
    world: "Vault Mountain",
    district: 1,
    question: "In a pretend budget you have 12 Units and want to save 8. How many can you spend?",
    choices: ["8", "4", "12"],
    correct: 1,
    explanation: "12 minus 8 equals 4. Saving first protects your goal.",
  },
  {
    world: "Studio Island",
    district: 3,
    question: "Your paper bridge collapses during a test. What should you try?",
    choices: ["Give up", "Hide the result", "Change one part and test again"],
    correct: 2,
    explanation: "Testing one change at a time helps you discover what works.",
  },
  {
    world: "Market Harbor",
    district: 2,
    question:
      "A pretend stall spends 6 Units on materials and receives 10 Units. What remains after costs?",
    choices: ["4 Units", "16 Units", "10 Units"],
    correct: 0,
    explanation: "Revenue minus costs is 10 minus 6, or 4. This is only a practice budget.",
  },
  {
    world: "Learning Lagoon",
    district: 4,
    question: "Which action helps protect ocean wildlife?",
    choices: [
      "Leave plastic on the beach",
      "Put litter in the correct bin with adult help",
      "Feed wild animals",
    ],
    correct: 1,
    explanation: "Keeping litter out of waterways helps protect habitats.",
  },
  {
    world: "Showcase Gallery",
    question: "You display a project made with a friend. How should you describe it?",
    choices: ["Claim all the credit", "Remove their name", "Credit both contributors"],
    correct: 2,
    explanation: "Sharing credit is honest and celebrates teamwork.",
  },
  {
    world: "Give Grove",
    question: "A new classmate is alone. What is a kind first step?",
    choices: ["Invite them to join a group activity", "Demand they join", "Ignore them"],
    correct: 0,
    explanation: "An invitation gives someone a choice and helps them feel included.",
  },
  {
    world: "Academy of Tomorrow",
    question:
      "Two plants receive different amounts of light. What should stay the same for a fair test?",
    choices: ["Nothing", "Water and soil conditions", "Only the plant names"],
    correct: 1,
    explanation: "Keeping other conditions alike helps you test the effect of light.",
  },
];
