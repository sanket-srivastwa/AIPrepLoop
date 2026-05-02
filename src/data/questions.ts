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
  // Additional Product Sense
  { id: 21, category: "Product Sense", text: "How would you improve LinkedIn's job search experience?" },
  { id: 22, category: "Product Sense", text: "Design a product to help first-time homebuyers navigate the process." },
  { id: 23, category: "Product Sense", text: "How would you improve YouTube's recommendation algorithm?" },
  { id: 24, category: "Product Sense", text: "Design a feature to help people manage their screen time better." },
  { id: 25, category: "Product Sense", text: "How would you improve Google Meet for remote teams?" },

  // Additional Metrics
  { id: 26, category: "Metrics", text: "How would you measure the success of LinkedIn's newsfeed?" },
  { id: 27, category: "Metrics", text: "Uber's ride completion rate dropped 8% last month. How do you investigate?" },
  { id: 28, category: "Metrics", text: "What metrics would you use to evaluate the health of a marketplace like Amazon?" },
  { id: 29, category: "Metrics", text: "How would you measure the success of Duolingo?" },
  { id: 30, category: "Metrics", text: "Netflix's average watch time per session dropped 15%. Walk me through your diagnosis." },
  { id: 31, category: "Metrics", text: "What is your north star metric for WhatsApp and why?" },
  { id: 32, category: "Metrics", text: "How would you measure the success of Google Search?" },

  // Additional Execution
  { id: 33, category: "Execution", text: "You're launching a new feature in 2 weeks but QA found a critical bug. What do you do?" },
  { id: 34, category: "Execution", text: "Two of your top engineers just resigned. How do you handle the roadmap?" },
  { id: 35, category: "Execution", text: "Your A/B test shows conflicting results across regions. How do you decide what to ship?" },
  { id: 36, category: "Execution", text: "How do you manage a roadmap when you have no engineering bandwidth for 6 weeks?" },
  { id: 37, category: "Execution", text: "A sales team keeps requesting custom features for individual clients. How do you handle this?" },
  { id: 38, category: "Execution", text: "You disagree with your VP's product decision. What do you do?" },

  // Additional Strategy
  { id: 39, category: "Strategy", text: "How would you think about Google entering the healthcare market?" },
  { id: 40, category: "Strategy", text: "Should Meta build a standalone AI assistant app? Make the case." },
  { id: 41, category: "Strategy", text: "How would you grow WhatsApp's revenue without hurting user trust?" },
  { id: 42, category: "Strategy", text: "A well-funded startup just copied your core feature. What's your response?" },
  { id: 43, category: "Strategy", text: "How would you decide whether to build, buy, or partner for a new capability?" },
  { id: 44, category: "Strategy", text: "Should Google build its own smartphone chip? Walk me through the decision." },

  // Design
  { id: 45, category: "Design", text: "Design an app to help people track their mental health." },
  { id: 46, category: "Design", text: "How would you redesign the airport check-in experience?" },
  { id: 47, category: "Design", text: "Design a product to help elderly people stay connected with family." },
  { id: 48, category: "Design", text: "How would you design a carpooling feature for Google Maps?" },

  // Behavioural
  { id: 49, category: "Behavioural", text: "Tell me about a time you made a product decision with incomplete data." },
  { id: 50, category: "Behavioural", text: "Describe a situation where you had to influence without authority." },
  { id: 51, category: "Behavioural", text: "Tell me about a product you launched that failed. What did you learn?" },
  { id: 52, category: "Behavioural", text: "How do you handle disagreements between engineering and design on your team?" },
  { id: 53, category: "Behavioural", text: "Tell me about a time you had to say no to a stakeholder. How did you handle it?" },
];

export const categories: QuestionCategory[] = [
  "Product Sense",
  "Metrics",
  "Execution",
  "Strategy",
  "Design",
  "Behavioural"
];
