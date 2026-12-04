/* eslint-disable @typescript-eslint/no-explicit-any */
/** Lazily loads zxcvbn-ts (v4) with the common + English dictionaries. Returns a checker function. */
let ready: Promise<(pw: string) => any> | null = null;
export function loadZxcvbn() {
  return (ready ??= (async () => {
    const [{ ZxcvbnFactory }, common, en]: any[] = await Promise.all([import("@zxcvbn-ts/core"), import("@zxcvbn-ts/language-common"), import("@zxcvbn-ts/language-en")]);
    const z = new ZxcvbnFactory({ translations: en.translations, graphs: common.adjacencyGraphs, dictionary: { ...common.dictionary, ...en.dictionary } });
    return (pw: string) => z.check(pw);
  })().catch((e) => {
    ready = null;
    throw e;
  }));
}
