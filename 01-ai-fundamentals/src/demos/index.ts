// Runs every demo in sequence.
await import("./linear-regression.demo.js");
console.log("\n" + "-".repeat(70) + "\n");
await import("./logistic-regression.demo.js");
console.log("\n" + "-".repeat(70) + "\n");
await import("./kmeans.demo.js");
console.log("\n" + "-".repeat(70) + "\n");
await import("./neural-network.demo.js");
