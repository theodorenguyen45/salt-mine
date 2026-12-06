declare namespace APJS {
  /**
   * @class AIDrawTextureProvider
   * @description Provider for AI-generated texture assets. Use it as the control object returned by `texture.getControl()` on an AI Draw texture resource.
   * Configure generation inputs such as `prompt`, style-related properties, and dynamic properties, then set `play` to `true` to start generation.
   * The resource has an internal input texture that defaults to `Final Render Output`. Bind the AI Image Texture resource itself as the output texture; call `getControl()` only to configure generation through `prompt` and `play` and to listen for its result.
   *
   * @example
   * const provider = texture.getControl() as AIDrawTextureProvider;
   * provider.prompt = 'oil painting cat';
   * provider.play = true;
   */
  class AIDrawTextureProvider extends AIDrawAlgoScriptBase implements IDynamicAsset {
    /**
     * @description Starts AI texture generation.
     * Set to `true` to start a generation with the current prompt and configuration; after its result,
     * setting `play` again does not start another. `false` keeps the provider from starting one by
     * itself, and does not cancel one in flight.
     */
    set play(play: boolean);
  
    /**
     * @description Whether AI texture generation is enabled for this provider. Staying `true` does not
     * start another generation after a result.
     */
    get play(): boolean;
  
    get prompt(): string;
  
    set prompt(value: string);
  
    constructor(tex: effect.Amaz.RenderTexture);
  
    /**
     * @description Calls the listener as generation proceeds. Every callback is optional: `onBegin`
     * when a generation starts, `onSucceed` when its result arrives (it may then fade in over the
     * crossfade duration), `onFail` when it fails or times out (no reason is given yet: `message`
     * is empty). Adding the same object again has no effect. Remove it in `onDestroy`.
     */
    addGenerationListener(listener: AIDrawTextureListener): void;
  
    /**
     * @description Stops calling a listener added with `addGenerationListener`.
     */
    removeGenerationListener(listener: AIDrawTextureListener): void;
  }
}