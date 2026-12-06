declare namespace APJS {
  /**
   * Multi-language support for text written in scripts.
   */
  namespace I18n {
    /**
     * Mark text for translation and return it as written, with `{0}`, `{1}`, ... replaced by the extra arguments.
     * Effect House collects every `tr('...')` literal in your scripts and translates it when you submit the effect.
     * When the effect runs in TikTok, a Text component showing the returned text, whole or inside a longer string,
     * is displayed in the viewer's language, and the viewer's original / translated toggle switches it. The values
     * `tr` returns stay in the original language, but reading a Text back returns what it displays: keep game logic
     * on keys or indexes, never on displayed text. Call it from `onStart` or later, not in a field initializer: the
     * editor constructs the component to read its defaults, where `APJS.I18n` is not available.
     * @param text Original text, as a string literal.
     * @param args Values for the `{0}`, `{1}`, ... placeholders.
     * @example
     * text.text = APJS.I18n.tr('Game Over');
     * text.text = APJS.I18n.tr('{0}s left', secondsLeft);
     */
    function tr(text: string, ...args: unknown[]): string;
  }
}
