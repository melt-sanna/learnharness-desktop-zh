
import {createContext, useContext, useState} from "react";
import {ChevronDownIcon} from "lucide-react";
import {ConfidenceRail} from "./components/confidence-rail";
import {StatusBadge} from "./components/ui/status-badge";
import {blurAfterPointerClick} from "./components/focus-hygiene";
import {cn} from "./lib/utils";

const Host = createContext(null);
function Content({children, inline=false}) {
    const {Rich} = useContext(Host);
    return <Rich inline={inline}>{children}</Rich>;
}
export function AnswerHistory({card, chatId, Media, Rich}) {
    return <Host.Provider value={{chatId, Media, Rich}}>
        <div className="lh-answer-history">
            {card.answer ? <AnsweredCard card={card}/> : card.kind === "problem" ?
                <ProblemCard card={card}/> :
                <><Content>{card.text}</Content><SubmittedImages images={card.media}/></>}
        </div>
    </Host.Provider>;
}
export function SubmittedImages({ images }: { images?: readonly string[] }) {
	const { Media, chatId } = useContext(Host);
	if (!images?.length) return null;
	return <div className="w-full space-y-3" data-testid="submitted-images">
		<Media chatId={chatId} ids={images}/>
</div>;
}
export function ThinkingBlock({
	label = "YOUR THINKING",
	text,
	images,
	testId,
	dataCommit,
	inCard = false,
}: {
	label?: string;
	text: string;
	images?: readonly string[];
	testId?: string;
	/** The practice marker's register flag (commit vs nudge). */
	dataCommit?: boolean;
	/** On the card's own background: no band (the accent read too light). */
	inCard?: boolean;
}) {
	const [open, setOpen] = useState(true);
	return (
		/* The rail GROUPS and the rail IS THE MISSING CHARACTER (owner
		   rounds, 2026-10-05): the heading sits INSIDE the rail, and the
		   rail's full width (border + padding) is exactly THREE CHARACTERS of
		   the mono heading font — 'YOUR THINKING' is three chars shorter
		   than 'AGENT'S THINKING', so with the user row offset by the rail
		   and the agent row flush, the chevrons line up vertically. Three
		   (not one, owner round 5): the wider gap reads better than the
		   cramped single-char rail. The heading
		   register is the card eyebrows' small mono caps (text-xs = the
		   11px rung). */
		<div
			data-testid={testId}
			data-commit={dataCommit === undefined ? undefined : dataCommit ? "true" : "false"}
			className={cn(
				// Round five (owner, 2026-10-07): total inset still 3ch (the
				// chevron law); the rail narrows (14px gap), padding 4px, pr-4
				// keeps the text off the band's right edge. In-card rows take
				// NO band — the accent lift read too light; rail only.
				"lh-card-enter my-2 w-full border-l-[calc(3ch-14px)] border-muted-foreground/30 py-1 pl-[14px] pr-4 font-ui text-xs",
				inCard ? "" : "bg-card",
			)}
		>
			<button
				type="button"
				data-testid={testId ? `${testId}-trigger` : undefined}
				onClick={(e) => {
					setOpen((v) => !v);
					blurAfterPointerClick(e);
				}}
				aria-expanded={open}
				className="flex w-full items-center gap-2 font-medium uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
			>
				{label}
				<ChevronDownIcon className={cn("size-4 shrink-0 transition-transform", open ? "rotate-180" : "rotate-0")} />
			</button>
			{open && (
				<div>{text && <span className="lh-prose mt-1.5 block whitespace-pre-wrap text-[15px] italic text-foreground/50">{text}</span>}<SubmittedImages images={images} /></div>
			)}
		</div>
	);
}
function ProblemCard({card}) {
 const statement = card.text;
 return (
		<div data-testid="problem-card" className="lh-card-enter my-1 rounded-xl border bg-card p-4">
			<div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">练习题</div>
			<div className="lh-prose text-[15px]">
				<Content>{statement}</Content><SubmittedImages images={card.media}/>
			</div>
		</div>
	);
}


function AnsweredCard({card}) {
    const [whyOpen, setWhyOpen] = useState(true);
    const answer = card.answer;
    const isQuiz = card.kind === "quiz";
    const selectedIdx = new Set(answer.selected);
    const label = ({quiz:"小测",ask:"提问",explain:"解释",problem:"练习题"})[card.kind] ?? "作答";
    return (
		<>
		{(answer.readingThinking || !!answer.readingMedia?.length) && (
			<ThinkingBlock testId="reading-thinking-block" label="阅读时的思路" text={answer.readingThinking ?? ""} images={answer.readingMedia} />
		)}
		{/* [&>*:last-child]:mb-0 (owner round, 2026-10-07): on ask cards the
		    thinking row is the last child — its my-3 stacked with the card's
		    p-4 into a 28px void below (12px above); the card's own padding is
		    the bottom rhythm when a row ends the card. */}
		<div
			
			className="rounded-xl border bg-card p-4 text-card-foreground [&>*:last-child]:mb-0"
			data-testid="answered-card"
			data-question-layout="stacked">
			<div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
				
                {label}
                {answer.correct === true && <StatusBadge text="答对了" color="var(--lh-success)" />}
                {answer.correct === false && <StatusBadge text="回答有误" color="var(--lh-error)" />}
            </div>
            
            <div className="mb-3 font-medium">
                <Content>{card.text}</Content>
                <SubmittedImages images={card.media}/>
            </div>
            {card.context && <div className="mb-3 text-sm text-muted-foreground">
                <Content>{card.context}</Content>
            </div>}
            {!!card.options?.length && (
                <div className="flex flex-col gap-1.5 text-sm">
					{card.options.map((opt, i) => {
						const sel = selectedIdx.has(opt.index);
						const letter = i < 26 ? String.fromCharCode(65+i) : "";
						return (
							<div
								key={opt.index} data-selected={sel}
								className={cn(
									"flex items-center gap-2 rounded-lg border px-3 py-1.5",
									sel && "border-primary bg-accent",
								)}
							>
								{letter && <span data-option-letter={letter} className="w-3 shrink-0 text-center text-xs font-medium text-muted-foreground/70">{letter}</span>}
								<span data-answered-option-label="" className={cn(!sel && "text-muted-foreground")}>
									
                                    {sel && <span className="sr-only">已选 </span>}
                                    <Content inline>{opt.label}</Content>
                                </span>
							</div>
						);
					})}
					
                </div>
            )}
            {answer.text && <div className="lh-prose mt-2 whitespace-pre-wrap">{answer.text}</div>}
            <SubmittedImages images={answer.media} />

			{/* The confidence record (owner round 6): the slider's rail, disc
			    removed — the missing handle itself says "this is a record, not a
			    control". Same paint, same ticks, same ramp, same % read-out as the
			    live dock. Quiz answers only, and only when a confidence exists:
			    "I don't know" sent none (its slider was grayed out), explain and
			    ask never had one, and records from before the feature carry no
			    field — nothing to show, nothing rendered. */}
			{isQuiz && answer.confidence != null && (
				<div className="mt-3 flex items-center gap-3" data-testid="answered-confidence">
					<span className="text-xs text-muted-foreground">确信度</span><ConfidenceRail value={answer.confidence} className="min-w-0 flex-1" />
					{/* Sized for "100%", shorter values centered (as on the question card). */}
					<span className="w-[4ch] shrink-0 text-center font-mono text-sm tabular-nums text-muted-foreground">
						{answer.confidence}%
					</span>
				</div>
			)}
			{((answer.thinking) || !!answer.thinkingMedia?.length) && (
				/* The SAME unified row (owner round, 2026-10-05): the quiz answer's
				    thinking is the identical collapsible ThinkingBlock — one
				    geometry, but NO band on the card (owner round five, 2026-10-07:
				    the accent lift read too light); rail only, heights identical. */
				<ThinkingBlock
					testId="your-thinking"
					label="答题思路"
					text={answer.thinking ?? ""}
					images={answer.thinkingMedia}
					inCard
				/>
			)}

			{answer.explanation && (
				<div className="mt-2" data-testid="tucked-explanation">
					<button
						type="button"
						aria-expanded={whyOpen} onClick={() => setWhyOpen((v) => !v)}
						className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
					>
						{whyOpen ? "收起解析" : "展开解析"}
					</button>
					{whyOpen && (
						<div className="mt-1.5 rounded-lg bg-muted py-2 text-sm text-foreground/50">
							<Content>{answer.explanation}</Content>
						</div>
					)}
				</div>
			)}

			
		</div>
		</>
	);
}
