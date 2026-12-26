/**
 * What get_chat_stats() returns (docs/sql/2026-12-26_chat.sql).
 * @typedef {Object} ChatStats
 * @property {number} chats
 * @property {number} labeled Chats that have been sorted; `solved` is out of these.
 * @property {number} solved
 * @property {number} askedForPerson
 * @property {number} personJoined
 * @property {number | null} medianWaitSeconds
 * @property {number} reachedCart
 * @property {{ topic: string, count: number }[]} topics
 * @property {{ name: string, count: number }[]} missingProducts
 * @property {{ id: string, question: string, created_at: string }[]} unanswered
 */

export {};
