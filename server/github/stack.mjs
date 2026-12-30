// The stack a pull request sits in, rebuilt from the open ones' branch names.
const STACK_DEPTH_MAX = 10;

// Every open PR's branches, to rebuild the stack a PR sits in from base and head branch names.
export const STACK_QUERY = `query($owner:String!,$name:String!){
  repository(owner:$owner,name:$name){pullRequests(states:OPEN,first:100,orderBy:{field:CREATED_AT,direction:DESC}){nodes{
    number title isDraft state headRefName baseRefName reviewDecision additions deletions
  }}}
}`;

// Top to bottom, like GitHub: the PRs built on this one, this one, then the PRs it is built on.
// Empty when the PR is alone. Where several PRs build on the same branch, they all show and the walk up stops.
export function buildStack(pull, openPulls) {
  const below = [];
  for (let base = pull.baseRefName; below.length < STACK_DEPTH_MAX; ) {
    const parent = openPulls.find(
      (candidate) => candidate.headRefName === base
    );
    if (!parent || parent.number === pull.number) break;
    below.push(parent);
    base = parent.baseRefName;
  }
  const above = [];
  for (let head = pull.headRefName; above.length < STACK_DEPTH_MAX; ) {
    const children = openPulls.filter(
      (candidate) =>
        candidate.baseRefName === head && candidate.number !== pull.number
    );
    above.unshift(...children);
    if (children.length !== 1) break;
    head = children[0].headRefName;
  }
  if (!below.length && !above.length) return [];
  return [...above, pull, ...below].map((node) =>
    summarizeStackPull(node, node.number === pull.number)
  );
}

// "2/3"-style position counted from the base branch, or null for a PR outside any stack.
export function stackPosition(pull, openPulls) {
  const stack = buildStack(pull, openPulls);
  if (!stack.length) return null;
  return {
    index: stack.length - stack.findIndex((node) => node.current),
    size: stack.length,
  };
}

function summarizeStackPull(node, current) {
  return {
    number: node.number,
    title: node.title,
    head: node.headRefName,
    base: node.baseRefName,
    state: node.state,
    is_draft: node.isDraft,
    review_decision: node.reviewDecision,
    additions: node.additions,
    deletions: node.deletions,
    current,
  };
}
