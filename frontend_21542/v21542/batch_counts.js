// Effective work items, not just explicitly selected batch entries.
export function effectiveBatchCounts(angleCount, poseCount) {
  const cameras=Math.max(1,angleCount), poses=Math.max(1,poseCount);
  return {cameras,poses,total:cameras*poses};
}
