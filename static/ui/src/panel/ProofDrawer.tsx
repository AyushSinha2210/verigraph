import { useState } from 'preact/hooks';
import { canonicalize } from '../../../../src/core/canonical';
import { hashLeaf, verifyProof } from '../../../../src/core/merkle';
import type { IssueProof, LeafProof } from '../../../../src/services/snapshot';
import { Button, Notice, Table } from '../components/ui';
import { call } from '../lib/call';
import { formatDateTime, plural, shortHash } from '../lib/format';
import { useAction } from '../lib/hooks';

/** Recomputed in this browser from the record itself, so the server's word is not enough to pass. */
export function proofHolds(proof: LeafProof, root: string): boolean {
  return hashLeaf(canonicalize(proof.leaf)) === proof.leafHash && verifyProof(proof.leafHash, proof.proof, root);
}
