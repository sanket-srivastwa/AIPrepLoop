export type QuestionCategory =
  | "Product Sense"
  | "Metrics"
  | "Execution"
  | "Strategy"
  | "Design"
  | "Behavioural";

export interface Question {
  id: number;
  category: QuestionCategory;
  text: string;
}

export const questions: Question[] = [
  { id: 1, category: "Product Sense", text: "How would you improve Google Maps?" },
  { id: 2, category: "Product Sense", text: "Design a product for elderly people to manage their medications." },
  { id: 3, category: "Product Sense", text: "How would you improve Spotify's discovery feature?" },
  { id: 4, category: "Product Sense", text: "What product would you build to help remote teams collaborate better?" },
  { id: 5, category: "Product Sense", text: "How would you redesign the Google Search results page?" },
  { id: 6, category: "Metrics", text: "How would you measure the success of Gmail?" },
  { id: 7, category: "Metrics", text: "YouTube's watch time dropped 10% last week. How do you diagnose this?" },
  { id: 8, category: "Metrics", text: "What metrics would you use to evaluate Google Drive's health?" },
  { id: 9, category: "Metrics", text: "How would you measure the success of Google Pay?" },
  { id: 10, category: "Metrics", text: "Instagram's likes are down 20%. Walk me through how you'd investigate." },
  { id: 11, category: "Execution", text: "You have 3 features to ship, but only bandwidth for 2. How do you decide?" },
  { id: 12, category: "Execution", text: "A critical bug affects 5% of users. How do you handle it?" },
  { id: 13, category: "Execution", text: "How do you prioritise a roadmap when engineering, sales, and design all disagree?" },
  { id: 14, category: "Execution", text: "Your PM counterpart is blocking your team's progress. What do you do?" },
  { id: 15, category: "Execution", text: "How do you decide when a product is ready to launch?" },
  { id: 16, category: "Strategy", text: "Should Google build a social network? Make the case for and against." },
  { id: 17, category: "Strategy", text: "How would you grow Google Meet's market share against Zoom?" },
  { id: 18, category: "Strategy", text: "A competitor just launched a feature identical to yours. What do you do?" },
  { id: 19, category: "Strategy", text: "How would you enter the Indian market with a new Google product?" },
  { id: 20, category: "Strategy", text: "Should Spotify move into podcasting? Build the business case." },
];

export const categories: QuestionCategory[] = [
  "Product Sense",
  "Metrics",
  "Execution",
  "Strategy",
  "Design",
  "Behavioural"
];
