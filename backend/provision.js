const { provision } = require("./credentials");
const id = process.argv[2];
if (!id || !/^[\w-]{1,50}$/.test(id))
  throw Error(
    "Supply a sensor ID using letters, digits, underscores or hyphens.",
  );
const { deviceKey, pairingCode } = provision(id);
console.log("Device key (simulator only):", deviceKey);
console.log("One-time pairing code (owner only):", pairingCode);
