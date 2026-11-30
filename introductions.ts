import data from './introductions.json';
import type {Entry} from './core';
// The Academic introductions set (shipped in 1.5.0): 38 essay introduction
// sentence templates filed under the Introduction section, subheading
// "Academic introductions", in four move groups that run in the order an
// introduction does: Orient, Problem / Question, What's at Stake, and
// Thesis last. They are ordinary bundled entries in the library schema;
// they live in their own file so library.json (the 288 entries through
// 1.4.0) stays untouched, and their IDs sit in additions.json, so
// licensing.ts gates them exactly like the Classic Moves additions:
// never part of the starter set or of the library a Legacy install
// already held, open with a license or a vesting snapshot that names
// them. main.ts merges them into the bundled list at load.
export const INTRODUCTION_SECTION='Introduction';
export const INTRODUCTION_SUBHEADING='Academic introductions';
export const INTRODUCTION_GROUPS=['Orient','Problem / Question',"What's at Stake",'Thesis'];
export const introductionEntries:Entry[]=data.entries as Entry[];
