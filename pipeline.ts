// The three-option passage pipeline (editor spec, 2026-12-01), ported
// from the Reword plugin and adapted to this plugin's data and gating.
//
// Every passage-sized input produces exactly three complete options:
// Light, Moderate, and Substantial. The pipeline is fully local and
// deterministic: grammar and punctuation fixes first, then the
// structure-first engine (passage.ts) at each strength, with protected
// content (numbers, dates, citations, quotations, URLs, headings,
// hedges, and the writer's own Do Not Change list) shielded from every
// swap. Each candidate is verified against the original before it is
// allowed to exist; a candidate that loses protected content is
// replaced by the next safer option, and the safest floor is the
// grammar-fixed original itself. No change beats an unsafe change.

import { bankForWord } from './bank';
import type { BankEntry } from './bank';
import type { ParaphraseEntry } from './paraphrases';
import { FREE_PARAPHRASES } from './paraphrases';
import {
	confidenceForReason,
	currentReplacement,
	paraphrasePassage,
	renderPassage,
	specLabelForReason,
} from './passage';
import type { ParaphraseStrength, PassageResult } from './passage';
import {
	grammarFixes,
	protectedPhrasesFor,
	verifyPreservation,
} from './protect';
import type { PreservationReport, TextFix } from './protect';

export type TonePreference = 'neutral' | 'formal' | 'natural' | 'simpler';

export interface PipelinePrefs {
	/** Words and phrases the writer says must remain unchanged. */
	doNotChange: string[];
	/** Grammar, punctuation, and obvious clarity corrections only. */
	minimalChange: boolean;
	/** Keep the writer's own word choices in Light and Moderate. */
	preserveVoice: boolean;
	/** Drop swaps that make the text longer. */
	concise: boolean;
	tone: TonePreference;
	/** The professor's posture (Jason, 2026-12-02): synonyms lead, so
	 * word swaps are offered at every level instead of being reverted
	 * by Preserve my voice, each option carries teaching notes on the
	 * words it changed, and Substantial leans on the academic register.
	 * Precision over cleverness: a synonym that does not fit the
	 * writing is worse than no synonym at all. */
	professorMode: boolean;
}

export const DEFAULT_PIPELINE_PREFS: PipelinePrefs = {
	doNotChange: [],
	minimalChange: false,
	preserveVoice: true,
	concise: false,
	tone: 'neutral',
	professorMode: true,
};

/**
 * The passage flow's view of the bundled data under this install's
 * locks, mirroring exactly what the existing lead actions enforce: a
 * locked paraphrase library contributes only its free slice (the first
 * FREE_PARAPHRASES entries, the same slice the Paraphrase action
 * offers), and a locked word bank contributes nothing, the same
 * nothing the Synonyms action can swap in while locked. Unlocked data
 * passes through untouched.
 */
export function gatedData(
	paraphrases: ParaphraseEntry[],
	bank: BankEntry[],
	paraphraseLibraryLocked: boolean,
	wordBankLocked: boolean,
): { paraphrases: ParaphraseEntry[]; bank: BankEntry[] } {
	return {
		paraphrases: paraphraseLibraryLocked
			? paraphrases.slice(0, FREE_PARAPHRASES)
			: paraphrases,
		bank: wordBankLocked ? [] : bank,
	};
}

export interface ChangeSummaryLine {
	label: string;
	confidence: 'high' | 'medium' | 'low';
	count: number;
}

export interface PipelineOption {
	level: ParaphraseStrength;
	label: 'Light' | 'Moderate' | 'Substantial';
	result: PassageResult;
	/** The option as plain text, with current choices applied. */
	text: string;
	/** Grammar and punctuation fixes included in every option. */
	fixes: TextFix[];
	/** Explanation lines for the changes this option makes. */
	changes: ChangeSummaryLine[];
	/** The professor's teaching notes for this option: what each
	 * changed word became, what else it could have been, and how the
	 * alternatives differ. Empty unless professor mode built the
	 * options. */
	notes: ProfessorNote[];
	/** Set when verification rejected this level and a safer option
	 * was substituted; names the level actually used. */
	fellBackFrom: ParaphraseStrength | null;
	/** True when the option is the original wording (fixes aside):
	 * the text was already clear at this level. */
	unchanged: boolean;
	version: number;
}

export interface ThreeOptions {
	options: [PipelineOption, PipelineOption, PipelineOption];
	/** The grammar-fixed base text every option started from. */
	baseText: string;
}

const LEVELS: { level: ParaphraseStrength; label: PipelineOption['label'] }[] = [
	{ level: 'light', label: 'Light' },
	{ level: 'moderate', label: 'Moderate' },
	{ level: 'substantial', label: 'Substantial' },
];

function emptyResult(text: string): PassageResult {
	return {
		segments: [{ type: 'text', text }],
		groups: new Map(),
		version: 1,
		swapCount: 0,
	};
}

export function cloneResult(result: PassageResult): PassageResult {
	return {
		segments: result.segments.map((segment) =>
			segment.type === 'text'
				? { type: 'text' as const, text: segment.text }
				: { type: 'swap' as const, swap: { ...segment.swap } },
		),
		groups: new Map(
			[...result.groups.entries()].map(([key, group]) => [
				key,
				{ ...group },
			]),
		),
		version: result.version,
		swapCount: result.swapCount,
	};
}

/** How many swaps are currently applied in a result. */
export function appliedChangeCount(result: PassageResult): number {
	let count = 0;
	for (const segment of result.segments) {
		if (segment.type !== 'swap') continue;
		const group = result.groups.get(segment.swap.groupKey);
		if (group && group.choice >= 0) count++;
	}
	return count;
}

export function summarizeChanges(
	result: PassageResult,
	fixes: TextFix[],
): ChangeSummaryLine[] {
	const byLabel = new Map<string, ChangeSummaryLine>();
	for (const fix of fixes) {
		byLabel.set(fix.label, {
			label: fix.label,
			confidence: 'high',
			count: fix.count,
		});
	}
	for (const segment of result.segments) {
		if (segment.type !== 'swap' || !segment.swap.reason) continue;
		const group = result.groups.get(segment.swap.groupKey);
		if (!group || group.choice < 0) continue;
		const label = specLabelForReason(segment.swap.reason);
		const existing = byLabel.get(label);
		if (existing) existing.count++;
		else
			byLabel.set(label, {
				label,
				confidence: confidenceForReason(segment.swap.reason),
				count: 1,
			});
	}
	const order = ['high', 'medium', 'low'];
	return [...byLabel.values()].sort(
		(a, b) => order.indexOf(a.confidence) - order.indexOf(b.confidence),
	);
}

export interface ProfessorNote {
	/** The word or phrase as the writer wrote it. */
	original: string;
	/** The replacement this option uses for it. */
	chosen: string;
	/** The other alternatives the bank or the phrase offers. */
	alternatives: string[];
	/** The bank register the word's entry belongs to ('' for phrases,
	 * which carry no register). */
	register: string;
	/** The bank's usage note for the word, when it has one: how the
	 * alternatives differ in shade, register, or company kept. */
	note?: string;
}

/**
 * The professor's notes on one option: for every applied word or
 * phrase swap, the replacement chosen, the alternatives that were
 * passed over, and the bank's register and usage note, so the writer
 * learns the range of the word instead of just receiving a swap.
 * Groups that are reverted, and swaps whose chosen text is the
 * original wording, teach nothing and are left out.
 */
export function professorNotes(
	result: PassageResult,
	bank: BankEntry[],
	limit = 12,
): ProfessorNote[] {
	const notes: ProfessorNote[] = [];
	const seen = new Set<string>();
	for (const segment of result.segments) {
		if (notes.length >= limit) break;
		if (segment.type !== 'swap') continue;
		const swap = segment.swap;
		if (
			swap.reason !== 'Word choice improved' &&
			swap.reason !== 'Meaning-preserving phrase change'
		)
			continue;
		if (seen.has(swap.groupKey)) continue;
		seen.add(swap.groupKey);
		const group = result.groups.get(swap.groupKey);
		if (!group || group.choice < 0) continue;
		const chosen = currentReplacement(result, swap);
		if (chosen === swap.original) continue;
		if (swap.groupKey.startsWith('word:')) {
			const entries = bankForWord(
				bank,
				swap.groupKey.slice('word:'.length),
			);
			const alternatives: string[] = [];
			for (const entry of entries) {
				for (const alternative of entry.alternatives) {
					if (
						alternative.toLowerCase() !== chosen.toLowerCase() &&
						alternative.toLowerCase() !==
							swap.original.toLowerCase() &&
						!alternatives.includes(alternative)
					)
						alternatives.push(alternative);
				}
			}
			notes.push({
				original: swap.original,
				chosen,
				alternatives,
				register: entries[0]?.register ?? '',
				note: entries.find((entry) => entry.note)?.note,
			});
		} else {
			notes.push({
				original: swap.original,
				chosen,
				alternatives: swap.options.filter(
					(option) => option !== chosen && option !== swap.original,
				),
				register: '',
			});
		}
	}
	return notes;
}

const FORMAL_REGISTERS = ['Academic', 'Formal', 'Professional'];
const PLAIN_REGISTERS = ['General'];

/**
 * Which bank registers supply a level's alternatives first. Tone is
 * honored through register, never word length: More formal puts the
 * academic and formal registers first at every level, Simpler wording
 * puts the general register first, and in professor mode Substantial
 * is the elevated version, so it draws on the formal registers unless
 * the writer asked for plainer words. Anything else keeps the bank's
 * own ordering.
 */
function registerPreferenceFor(
	prefs: PipelinePrefs,
	level: ParaphraseStrength,
): string[] | undefined {
	if (prefs.tone === 'formal') return FORMAL_REGISTERS;
	if (prefs.tone === 'simpler') return PLAIN_REGISTERS;
	if (prefs.professorMode && level === 'substantial')
		return FORMAL_REGISTERS;
	return undefined;
}

/** Post-choice preference filters, applied per group. */
function applyPreferenceFilters(
	result: PassageResult,
	level: ParaphraseStrength,
	prefs: PipelinePrefs,
): void {
	const firstSwapByGroup = new Map<string, { original: string; options: string[]; optionIds: number[]; reason?: string }>();
	for (const segment of result.segments) {
		if (segment.type !== 'swap') continue;
		if (!firstSwapByGroup.has(segment.swap.groupKey))
			firstSwapByGroup.set(segment.swap.groupKey, segment.swap);
	}
	for (const [groupKey, swap] of firstSwapByGroup) {
		const group = result.groups.get(groupKey);
		if (!group || group.choice < 0) continue;
		if (
			prefs.preserveVoice &&
			!prefs.professorMode &&
			level !== 'substantial' &&
			swap.reason === 'Word choice improved'
		) {
			group.choice = -1;
			continue;
		}
		if (prefs.concise) {
			const at = swap.optionIds.indexOf(group.choice);
			const replacement = at === -1 ? swap.original : swap.options[at];
			if ((replacement ?? '').length > swap.original.length + 2)
				group.choice = -1;
		}
	}
}

export interface LevelOutcome {
	result: PassageResult;
	report: PreservationReport;
}

/** Lines whose format is content: headings and list items. */
function structuralLines(text: string): string[] {
	return text
		.split('\n')
		.map((line) => line.trim())
		.filter(
			(line) =>
				/^#{1,6}\s/.test(line) || /^[-*•]\s/.test(line) || /^\d+[.)]\s/.test(line),
		);
}

/**
 * Format preservation, checked alongside meaning: the candidate must
 * keep the same paragraph blocks as the base text, and every heading
 * and list line must survive verbatim on its own line. A revision
 * that merges a heading into a sentence, or rewrites a list item,
 * fails here and falls back to the safer option.
 */
export function structureIntact(baseText: string, candidate: string): boolean {
	if (baseText.split('\n\n').length !== candidate.split('\n\n').length)
		return false;
	const candidateLines = new Set(
		candidate.split('\n').map((line) => line.trim()),
	);
	return structuralLines(baseText).every((line) => candidateLines.has(line));
}

function buildLevel(
	baseText: string,
	originalText: string,
	paraphrases: ParaphraseEntry[],
	bank: BankEntry[],
	prefs: PipelinePrefs,
	level: ParaphraseStrength,
	version: number,
	protectedPhrases: string[],
): LevelOutcome {
	if (prefs.minimalChange) {
		return {
			result: emptyResult(baseText),
			report: verifyPreservation(originalText, baseText),
		};
	}
	const result = paraphrasePassage(baseText, paraphrases, bank, version, {
		strength: level,
		protectedPhrases,
		registerPreference: registerPreferenceFor(prefs, level),
	});
	applyPreferenceFilters(result, level, prefs);
	const candidateText = renderPassage(result);
	const report = verifyPreservation(originalText, candidateText);
	if (!structureIntact(baseText, candidateText)) {
		report.ok = false;
		report.missing.push('(paragraph, heading, or list structure)');
	}
	return { result, report };
}

/** The full pipeline: exactly three verified options for any input. */
export function buildThreeOptions(
	text: string,
	paraphrases: ParaphraseEntry[],
	bank: BankEntry[],
	prefs: PipelinePrefs = DEFAULT_PIPELINE_PREFS,
): ThreeOptions {
	const fixed = grammarFixes(text);
	const baseText = fixed.text;
	const protectedPhrases = [
		...protectedPhrasesFor(text),
		...prefs.doNotChange,
	];
	const built = new Map<ParaphraseStrength, PipelineOption>();
	let safer: PassageResult | null = null;
	for (const { level, label } of LEVELS) {
		const outcome = buildLevel(
			baseText,
			text,
			paraphrases,
			bank,
			prefs,
			level,
			1,
			protectedPhrases,
		);
		let result = outcome.result;
		let fellBackFrom: ParaphraseStrength | null = null;
		if (!outcome.report.ok) {
			result = safer ? cloneResult(safer) : emptyResult(baseText);
			fellBackFrom = level;
		}
		safer = result;
		built.set(level, {
			level,
			label,
			result,
			text: renderPassage(result),
			fixes: fixed.fixes,
			changes: summarizeChanges(result, fixed.fixes),
			notes: prefs.professorMode
				? professorNotes(result, bank)
				: [],
			fellBackFrom,
			unchanged: renderPassage(result) === baseText,
			version: 1,
		});
	}
	return {
		options: [
			built.get('light') as PipelineOption,
			built.get('moderate') as PipelineOption,
			built.get('substantial') as PipelineOption,
		],
		baseText,
	};
}
