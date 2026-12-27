export type StemSubject = "Biology" | "Physics" | "Computer Science";

export interface StemQuestion {
  id: string;
  subject: StemSubject;
  title: string;
  prompt: string;
  atomicConcepts: [string, string, string, string];
  keyTerms: string[];
  modelAnswer: string;
}

export const STEM_QUESTIONS: StemQuestion[] = [
  {
    id: "osmosis",
    subject: "Biology",
    title: "Osmosis",
    prompt:
      "Explain how osmosis works in your own words — slang, analogies, and everyday language are totally welcome.",
    atomicConcepts: [
      "Mentions water/solvent movement",
      "Water moves from low solute to high solute concentration (high to low water concentration)",
      "Passes through a barrier/membrane",
      "Aims to balance concentration",
    ],
    keyTerms: [
      "osmosis",
      "solvent",
      "semi-permeable membrane",
      "concentration gradient",
      "equilibrium",
    ],
    modelAnswer:
      "Osmosis is the passive net movement of water (solvent) molecules across a selectively permeable membrane from a region of lower solute concentration (higher water potential) to a region of higher solute concentration (lower water potential), proceeding down the concentration gradient until dynamic equilibrium is reached.",
  },
  {
    id: "newtons-third-law",
    subject: "Physics",
    title: "Newton's Third Law",
    prompt:
      "Explain Newton's Third Law of Motion like you're breaking it down for a friend — no textbook phrasing required.",
    atomicConcepts: [
      "Identifies two interacting objects",
      "Forces are equal in magnitude",
      "Forces act in opposite directions",
      "Forces act on different bodies",
    ],
    keyTerms: [
      "action force",
      "reaction force",
      "equal magnitude",
      "opposite direction",
      "interacting bodies",
    ],
    modelAnswer:
      "Newton's Third Law of Motion states that whenever one object exerts a force on a second object, the second object simultaneously exerts a force of equal magnitude and opposite direction on the first object. Because this action-reaction pair acts on two different bodies, the forces do not cancel each other out on a single object.",
  },
  {
    id: "recursion",
    subject: "Computer Science",
    title: "Recursion",
    prompt:
      "Explain what recursion is in programming as casually as you want — think metaphors, vibes, or quick examples.",
    atomicConcepts: [
      "A function calls itself",
      "Includes a stopping/base case",
      "Breaks the problem into smaller parts",
      "Combines results back up without looping forever",
    ],
    keyTerms: [
      "recursive call",
      "base case",
      "recursive case",
      "call stack",
      "termination",
    ],
    modelAnswer:
      "Recursion is a problem-solving technique in which a function calls itself on a smaller or simpler version of the original problem (the recursive case) until it reaches a terminating condition (the base case) that returns directly. As each call finishes, the call stack unwinds to combine the subproblem results into the final solution and avoid infinite recursion.",
  },
];
