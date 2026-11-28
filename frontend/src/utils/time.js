export const localTime = (stamp, options) =>
  stamp
    ? new Date(
        stamp.includes("T") ? stamp : stamp.replace(" ", "T") + "Z",
      ).toLocaleString(undefined, options)
    : "—";
