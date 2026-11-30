import { describe, expect, it } from "vitest";
import { isAffirmation } from "../src/shared/affirm";
import { UI } from "../src/shared/i18n";
import { LANG_CODES } from "../src/shared/languages";

describe("affirmation detection", () => {
  it.each([
    "Yes, I agree",
    "yes",
    "Okay.",
    "I agree.",
    "Haan, manzoor hai",
    "haa ji theek hai",
    "हाँ, मंज़ूर है",
    "हां मंजूर है।",
    "जी हाँ",
    "ठीक है",
    "হ্যাঁ, আমি রাজি",
    "ಹೌದು, ನಾನು ಒಪ್ಪುತ್ತೇನೆ",
    "ஆமாம், நான் சம்மதிக்கிறேன்",
    "అవును, నేను ఒప్పుకుంటున్నాను",
    "हो, मला मान्य आहे",
    "चालेल",
  ])("accepts %s", (text) => {
    expect(isAffirmation(text)).toBe(true);
  });

  it.each([
    "",
    "   ",
    "No",
    "I don't agree",
    "I do not agree",
    "नहीं, मंज़ूर नहीं है",
    "nahi",
    "আমি রাজি না",
    "ಇಲ್ಲ",
    "இல்லை",
    "లేదు",
    "नाही",
    "What time do I come tomorrow",
    "मुझे हर महीने पैसा चाहिए",
  ])("rejects %s", (text) => {
    expect(isAffirmation(text)).toBe(false);
  });

  it("accepts the exact phrase we ask each person to say, in every language", () => {
    for (const l of LANG_CODES) expect(isAffirmation(UI.sayYes[l]), l).toBe(true);
  });

  it("matches whole words only", () => {
    expect(isAffirmation("hokey pokey")).toBe(false); // contains "ho"/"ok" inside words
    expect(isAffirmation("jitna")).toBe(false); // contains "ji"
  });
});
