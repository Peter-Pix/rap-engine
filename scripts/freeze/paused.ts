// Deliberate side-effect import before any I/O in suspended jobs.
throw new Error("Catalog freeze: job paused");
export {};
