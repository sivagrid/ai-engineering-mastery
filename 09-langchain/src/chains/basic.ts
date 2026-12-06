import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { RunnableLambda, RunnableParallel, RunnablePassthrough } from "@langchain/core/runnables";

/**
 * LCEL (LangChain Expression Language): every component is a Runnable with invoke/batch/stream,
 * and `.pipe()` composes them into a new Runnable.
 */
export const summaryPrompt = ChatPromptTemplate.fromMessages([
  ["system", "You summarise engineering text for a {audience}. Reply in at most {maxWords} words."],
  ["human", "{text}"],
]);

export function summaryChain(model: BaseChatModel) {
  return summaryPrompt.pipe(model).pipe(new StringOutputParser());
}

/** RunnableParallel runs branches concurrently on the same input and returns an object of results. */
export function analysisChain(model: BaseChatModel) {
  const summary = summaryChain(model);
  const stats = RunnableLambda.from((input: { text: string }) => ({ words: input.text.split(/\s+/).length, chars: input.text.length }));
  return RunnableParallel.from({
    summary: RunnableLambda.from((input: { text: string }) => ({ text: input.text, audience: "engineering manager", maxWords: "30" })).pipe(summary),
    stats,
    original: new RunnablePassthrough(),
  });
}
