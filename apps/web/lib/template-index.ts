export const starterIndex = [
  { id: "project-cost", name: "Project cost", category: "Finance" },
  { id: "order-routing", name: "Order routing", category: "Routing" },
  { id: "fulfillment", name: "Order fulfillment", category: "Commerce" },
  { id: "slack-message", name: "Slack notification", category: "Messaging" },
  { id: "slack-priority", name: "Priority order alert", category: "Messaging" },
  {
    id: "github-open-issues",
    name: "Open GitHub issues",
    category: "Development",
  },
  { id: "github-report", name: "File a GitHub issue", category: "Development" },
  {
    id: "postgres-orders",
    name: "PostgreSQL order lookup",
    category: "Commerce",
  },
  {
    id: "postgres-watch",
    name: "Watch PostgreSQL orders",
    category: "Commerce",
  },
  { id: "mysql-orders", name: "MySQL order lookup", category: "Commerce" },
  { id: "mysql-watch", name: "Watch MySQL orders", category: "Commerce" },
  { id: "mongodb-orders", name: "MongoDB order lookup", category: "Commerce" },
  { id: "mongodb-watch", name: "Watch MongoDB orders", category: "Commerce" },
  { id: "redis-cache", name: "Redis cache lookup", category: "Development" },
  { id: "redis-watch", name: "Watch Redis orders", category: "Development" },
  {
    id: "notion-watch",
    name: "Watch Notion page edits",
    category: "Development",
  },
] as const;
