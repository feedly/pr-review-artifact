export const MERGE_METHODS = ["squash", "merge", "rebase"];

export function allowedMergeMethods(repository) {
  const method2allowed = {
    squash: repository.squashMergeAllowed,
    merge: repository.mergeCommitAllowed,
    rebase: repository.rebaseMergeAllowed,
  };
  return MERGE_METHODS.filter((method) => method2allowed[method]);
}
