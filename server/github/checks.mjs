export function summarizeChecks(rollup) {
  if (!rollup) return null;
  const contexts = rollup.contexts.nodes;
  const passed = contexts.filter((node) =>
    ["SUCCESS", "NEUTRAL", "SKIPPED"].includes(node.conclusion ?? node.state)
  ).length;
  return { state: rollup.state, passed, total: contexts.length };
}
