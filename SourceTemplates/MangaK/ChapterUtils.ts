import type { ChapterItem } from './interfaces'

const CHAPTER_LABEL_PATTERN = /^(?:(?:chapter|ch\.?|episode|ep\.?)[\s-]*)?(\d+(?:\.\d+)?)([.-]\d+(?:[.-]\d+)*)?(?=$|[\s:(_-])/i

interface ResolvedChapter {
    chapter: ChapterItem
    chapNum: number
}

interface ParsedChapter extends ResolvedChapter {
    hasPrintedNumber: boolean
    compoundParts: number[]
    decimalIncrement: number
}

// Evenly space chapters between two bounds. Positions are one-based:
// three chapters between 100 and 101 receive 100.25, 100.5 and 100.75.
// A single "Notice Announcement" between 100.5 and 101 receives 100.75.
function numberBetween(lower: number, upper: number, position: number, chapterCount: number): number {
    const spacing = (upper - lower) / (chapterCount + 1)
    const value = lower + spacing * position
    const rounded = Number(value.toPrecision(15))
    // Remove floating-point noise only when rounding is small relative to the spacing.
    return Math.abs(rounded - value) < spacing / 4 ? rounded : value
}

function parseChapter(chapter: ChapterItem): ParsedChapter {
    // API numbers are sequence indexes, not necessarily the printed chapter numbers.
    const label = chapter.name.trim().match(CHAPTER_LABEL_PATTERN) ?? chapter.slug.match(CHAPTER_LABEL_PATTERN)
    const printedNumber = label?.[1]
    const number = label ? Number(printedNumber) : chapter.number ?? 0
    const decimalPlaces = printedNumber?.split('.')[1]?.length ?? 0

    return {
        chapter,
        hasPrintedNumber: label !== null && Number.isFinite(number),
        chapNum: Number.isFinite(number) ? number : 0,
        // For "Chapter 5.1-2-3", the printed number is 5.1 and the parts are [2, 3].
        compoundParts: label?.[2]?.slice(1).split(/[.-]/).map(Number) ?? [],
        // A printed 5.1 leaves room up to 5.2; a printed 5.10 leaves room up to 5.11.
        decimalIncrement: 10 ** -decimalPlaces
    }
}

function placeCompoundChapters(entries: ParsedChapter[]): void {
    const numberedChapters = entries
        .filter((entry) => entry.hasPrintedNumber)
        .sort((a, b) => a.chapNum - b.chapNum)

    for (let groupStart = 0; groupStart < numberedChapters.length;) {
        const baseNumber = numberedChapters[groupStart]!.chapNum
        let groupEnd = groupStart + 1
        while (groupEnd < numberedChapters.length && numberedChapters[groupEnd]!.chapNum === baseNumber) {
            groupEnd++
        }

        const sameNumberChapters = numberedChapters.slice(groupStart, groupEnd)
        const compoundChapters = sameNumberChapters
            .filter((entry) => entry.compoundParts.length > 0)
            .sort((a, b) => {
                // Compare each part numerically: 5.1-2 < 5.1-2-1 < 5.1-10.
                const sharedPartCount = Math.min(a.compoundParts.length, b.compoundParts.length)
                for (let index = 0; index < sharedPartCount; index++) {
                    const difference = a.compoundParts[index]! - b.compoundParts[index]!
                    if (difference) return difference
                }
                return a.compoundParts.length - b.compoundParts.length
            })

        // Duplicate compound labels share the same reading position.
        const uniquePartLabels = [...new Set(compoundChapters.map((entry) => entry.compoundParts.join('.')))]
        const positionByParts = new Map(
            uniquePartLabels.map((parts, index) => [parts, index + 1])
        )

        // Reserve the base number and fit compound labels before the next real decimal.
        const smallestIncrement = Math.min(...sameNumberChapters.map((entry) => entry.decimalIncrement))
        const nextPrintedNumber = numberedChapters[groupEnd]?.chapNum ?? Infinity
        const upperBound = Math.min(baseNumber + smallestIncrement, nextPrintedNumber)

        for (const entry of compoundChapters) {
            const position = positionByParts.get(entry.compoundParts.join('.'))!
            entry.chapNum = numberBetween(baseNumber, upperBound, position, uniquePartLabels.length)
        }
        groupStart = groupEnd
    }
}

function placeUnnumberedChapters(entries: ParsedChapter[]): void {
    // Notices and afterwords inherit their reading position, not the API's sequence number.
    // If sequence indexes are missing, the endpoint's newest-first order is the fallback.
    const hasCompleteSequence = entries.every((entry) => Number.isFinite(entry.chapter.number))
    const readingOrder = hasCompleteSequence
        ? [...entries].sort((a, b) => a.chapter.number! - b.chapter.number!)
        : [...entries].reverse()

    for (let runStart = 0; runStart < readingOrder.length;) {
        if (readingOrder[runStart]!.hasPrintedNumber) {
            runStart++
            continue
        }

        // Collect consecutive unnumbered chapters and find their numbered neighbors.
        let runEnd = runStart + 1
        while (runEnd < readingOrder.length && !readingOrder[runEnd]!.hasPrintedNumber) {
            runEnd++
        }
        const previousNumber = readingOrder[runStart - 1]?.chapNum
        const nextNumber = readingOrder[runEnd]?.chapNum

        // Without any numbered neighbors, keep the API-number fallback from parsing.
        if (previousNumber !== undefined || nextNumber !== undefined) {
            // Leading extras use the interval before the next chapter. Trailing extras,
            // or a next chapter that does not advance, use the interval after the previous one.
            const lowerBound = previousNumber ?? nextNumber! - 1
            const upperBound = nextNumber !== undefined && nextNumber > lowerBound
                ? nextNumber
                : lowerBound + 1
            const unnumberedCount = runEnd - runStart

            for (let index = runStart; index < runEnd; index++) {
                const position = index - runStart + 1
                readingOrder[index]!.chapNum = numberBetween(lowerBound, upperBound, position, unnumberedCount)
            }
        }
        runStart = runEnd
    }
}

// chapNum is a reading position, not always a literal printed chapter number.
// 1. Extract printed numbers from chapter names or slugs.
// 2. Place compound labels (e.g. 5.1-2 and 5.1-10) after their shared base number.
// 3. Place unnumbered notices and afterwords between their numbered neighbors.
// 4. Return resolved numbers in the original order, without modifying the input chapters.
export function resolveChapterNumbers(chapters: readonly ChapterItem[]): ResolvedChapter[] {
    const entries = chapters.map(parseChapter)
    placeCompoundChapters(entries)
    placeUnnumberedChapters(entries)
    return entries.map(({ chapter, chapNum }) => ({ chapter, chapNum }))
}
