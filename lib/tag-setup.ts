/**
 * Schild einrichten (SPEC 2.2): Wer ein freies Schild scannt und erst eine
 * Kasse anlegen oder ihr beitreten muss, bekommt den Code in einem kurzlebigen
 * Cookie vorgemerkt. Die Kassenansicht bietet danach "Schild verbinden" an.
 * Verbunden wird nie automatisch, immer nur per Tipp eines Admins.
 */

export const PENDING_TAG_COOKIE = "kk_pending_tag";
export const PENDING_TAG_MAX_AGE_SECONDS = 2 * 60 * 60;
