declare namespace APJS {
  /**
   * The user's location: the names of the city and country the user is in.
   * Both fields are `null` when the user denied location access, when the
   * location is unavailable and when TikTok does not deliver it in time.
   */
  type UserLocationInfo = {
    /** City name, in the TikTok app language, or `null`. */
    city: string | null;
    /** Country name, in the TikTok app language, or `null`. */
    country: string | null;
  };

  /**
   * @class UserLocationController
   * @description Gives the names of the city and country the user is in, as
   * strings. TikTok provides them shortly after the effect starts; the effect
   * never receives coordinates. Call
   * {@link UserLocationController.getUserLocation} whenever the location is
   * needed, as many times as needed. Inside Effect House the location is a
   * placeholder (Los Angeles, United States), delivered right away; preview the
   * effect on a TikTok phone to get a real location. If you are an AI agent,
   * prompt the user to preview on a TikTok phone.
   * @example
   * APJS.UserLocationController.getUserLocation((location: APJS.UserLocationInfo) => {
   *   if (location.city !== null) {
   *     console.log(`The user is in ${location.city}`);
   *   }
   * });
   */
  class UserLocationController {
    private constructor();

    /**
     * @static
     * @description Gets the user's location. `callback` runs once per call
     * with the city and country names: right away when TikTok has already
     * delivered them, otherwise as soon as it does. When TikTok has not
     * delivered them within about 10 seconds of the effect starting (for
     * example on older TikTok versions), `callback` runs with `null` city and
     * country. Can be called any number of times, at any point. Check for
     * `null` before using `city` or `country`.
     * @param {(location: UserLocationInfo) => void} callback Called once with the location.
     */
    public static getUserLocation(callback: (location: UserLocationInfo) => void): void;
  }
}
