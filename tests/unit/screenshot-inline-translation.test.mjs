import assert from "node:assert/strict";
import test from "node:test";
import {
  detectPrimaryLanguage,
  layoutTranslatedText,
  resolveInlineTranslationDirection,
  sampleLineColors,
} from "../../src/features/screenshot/inlineTranslation.ts";

test("detectPrimaryLanguage tells scripts apart, and Spanish from English", () => {
  assert.equal(detectPrimaryLanguage("微信电脑端截图"), "zh");
  assert.equal(detectPrimaryLanguage("Hello world from the island"), "en");
  assert.equal(detectPrimaryLanguage("Guardá los cambios antes de salir"), "es");
  assert.equal(detectPrimaryLanguage("¿Seguro?"), "es");
  assert.equal(detectPrimaryLanguage("こんにちは世界"), "ja");
  assert.equal(detectPrimaryLanguage("안녕하세요 세상"), "ko");
});

test("resolveInlineTranslationDirection keeps the setting and turns round when the text is already in the target", () => {
  // Both sides automatic: the native side reads the text and picks Spanish or English.
  assert.equal(resolveInlineTranslationDirection("auto", "Hello world"), "auto");
  assert.equal(resolveInlineTranslationDirection("auto/auto", "你好世界"), "auto");
  // A Spanish target turns to English for Spanish text, and stays for anything else.
  assert.equal(resolveInlineTranslationDirection("auto/es", "Save the changes before you leave"), "auto/es");
  assert.equal(resolveInlineTranslationDirection("auto/es", "Guardá los cambios antes de salir"), "auto/en");
  // Any other target turns to Spanish when the text is already in it.
  assert.equal(resolveInlineTranslationDirection("auto/en", "Guardá los cambios antes de salir"), "auto/en");
  assert.equal(resolveInlineTranslationDirection("auto/en", "Save the changes before you leave"), "auto/es");
  assert.equal(resolveInlineTranslationDirection("en-zh", "Hello world"), "en-zh");
  assert.equal(resolveInlineTranslationDirection("en-zh", "微信电脑端截图"), "auto/es");
  assert.equal(resolveInlineTranslationDirection("auto/ja", "こんにちは世界"), "auto/es");
  assert.equal(resolveInlineTranslationDirection("auto/ja", "Hello world"), "auto/ja");
  // An automatic target after a fixed source is left to the native side.
  assert.equal(resolveInlineTranslationDirection("ja/auto", "Hello world"), "ja/auto");
});

test("sampleLineColors picks outside ring background and highest-contrast interior foreground", () => {
  const width = 40, height = 24;
  const pixels = new Uint8ClampedArray(width * height * 4);
  // Fill light beige background (245, 240, 230)
  for (let i = 0; i < width * height; i++) {
    pixels[i * 4] = 245;
    pixels[i * 4 + 1] = 240;
    pixels[i * 4 + 2] = 230;
    pixels[i * 4 + 3] = 255;
  }
  // Draw dark blue strokes (20, 60, 180) inside box (6, 4, 28, 16)
  for (let y = 8; y < 16; y++) {
    for (let x = 10; x < 30; x += 2) {
      const idx = (y * width + x) * 4;
      pixels[idx] = 20;
      pixels[idx + 1] = 60;
      pixels[idx + 2] = 180;
    }
  }
  const sampled = sampleLineColors(pixels, width, height, { x: 6, y: 4, width: 28, height: 16 });
  assert.deepEqual(sampled.bgRgb, [245, 240, 230]);
  assert.deepEqual(sampled.fgRgb, [20, 60, 180]);
});

test("layoutTranslatedText shrinks single line first and wraps within box height when text is long", () => {
  const measure = (sample, fontSize) => sample.length * fontSize * 0.6;
  const shortFit = layoutTranslatedText("Hello", 200, 24, measure);
  assert.equal(shortFit.lines.length, 1);
  assert.ok(shortFit.fontSize >= 18 && shortFit.fontSize <= 24);

  const shrunkFit = layoutTranslatedText("Hello translated", 120, 24, measure);
  assert.equal(shrunkFit.lines.length, 1);
  assert.ok(shrunkFit.fontSize < shortFit.fontSize);

  const wrappedFit = layoutTranslatedText("A much longer translated sentence that needs wrapping inside a tall box", 110, 48, measure);
  assert.ok(wrappedFit.lines.length >= 2);
  assert.ok(wrappedFit.lines.length * wrappedFit.lineHeight <= 50);
});
