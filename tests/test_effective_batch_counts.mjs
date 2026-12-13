import assert from 'node:assert/strict';
import {effectiveBatchCounts} from '../frontend_21542/v21542/batch_counts.js';
for(const [a,p,c,n,t] of [[0,0,1,1,1],[8,0,8,1,8],[0,4,1,4,4],[8,4,8,4,32],[1,1,1,1,1],[0,512,1,512,512]]) assert.deepEqual(effectiveBatchCounts(a,p),{cameras:c,poses:n,total:t});
console.log('PASS: six effective-count cases');
