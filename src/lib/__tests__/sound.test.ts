import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SOUND_MODE,
  SOUND_MODE_OPTIONS,
  isValidSoundMode,
  resolveStoredSoundMode,
  soundEngine,
} from "../sound.ts";

describe("Web Audio sound engine & profiles", () => {
  it("defines all 4 sound modes with safe defaults and storage validation", () => {
    assert.equal(DEFAULT_SOUND_MODE, "thock");
    assert.deepEqual(
      SOUND_MODE_OPTIONS.map((o) => o.id),
      ["off", "thock", "mechanical", "typewriter"]
    );

    assert.equal(isValidSoundMode("off"), true);
    assert.equal(isValidSoundMode("thock"), true);
    assert.equal(isValidSoundMode("mechanical"), true);
    assert.equal(isValidSoundMode("typewriter"), true);
    assert.equal(isValidSoundMode("invalid"), false);
    assert.equal(isValidSoundMode(null), false);
  });

  it("resolves stored sound mode safely including legacy mute migration", () => {
    assert.equal(resolveStoredSoundMode("mechanical", "true"), "mechanical");
    assert.equal(resolveStoredSoundMode("typewriter", null), "typewriter");
    assert.equal(resolveStoredSoundMode("off", "false"), "off");
    assert.equal(resolveStoredSoundMode(null, "true"), "off");
    assert.equal(resolveStoredSoundMode(null, "false"), "thock");
    assert.equal(resolveStoredSoundMode("bogus-mode", null), "thock");
  });

  it("handles SSR / missing AudioContext gracefully without throwing", () => {
    const initialMode = soundEngine.getSoundMode();
    try {
      assert.equal(soundEngine.getServerSoundModeSnapshot(), "thock");
      assert.equal(soundEngine.getServerMutedSnapshot(), false);

      let notifications = 0;
      const unsub = soundEngine.subscribeSoundMode(() => {
        notifications += 1;
      });

      soundEngine.setSoundMode("mechanical", true);
      assert.equal(soundEngine.getSoundModeSnapshot(), "mechanical");
      assert.equal(soundEngine.getMutedSnapshot(), false);

      soundEngine.setMuted(true, true);
      assert.equal(soundEngine.getSoundModeSnapshot(), "off");
      assert.equal(soundEngine.getMutedSnapshot(), true);

      // Re-enabling via setMuted restores last active profile
      soundEngine.setMuted(false, true);
      assert.equal(soundEngine.getSoundModeSnapshot(), "mechanical");

      soundEngine.warmUp();
      soundEngine.play("click");
      soundEngine.play("space");
      soundEngine.play("error");
      soundEngine.play("cycle");
      soundEngine.play("complete");
      soundEngine.previewMode("typewriter");
      assert.equal(soundEngine.getSoundModeSnapshot(), "typewriter");
      assert.ok(notifications >= 4);

      unsub();
    } finally {
      soundEngine.setSoundMode(initialMode, false);
    }
  });
});
