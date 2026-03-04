// utils/diagnostics/classes/events.js

/* Public ---- */

/**
 * @fileoverview 定義結構化日誌事件的標準酬載格式。
 * 將核心追蹤屬性 (level, user_id, component_name 等) 提升至建構子的具名參數。
 */
class TraceEventPayload {
  /**
   * 建構一個結構化日誌事件酬載。
   * 採用單一物件解構作為主要參數，以強制提供關鍵屬性並避免參數順序錯誤。
   *
   * @param {object} coreFields - 包含所有核心和關鍵追蹤屬性的物件。
   * @param {string} coreFields.message - 日誌的主體訊息 (必須)。
   * @param {'info' | 'warn' | 'debug'} coreFields.level - 日誌級別 (必須)。
   * @param {string} [coreFields.user_id='unauthenticated'] - 觸發事件的使用者 ID。
   * @param {string} [coreFields.component_name] - 發生事件的元件或服務名稱(必須)。
   * @param {string} [coreFields.provider] - 平台或供應商名稱 (例如 LINE, Google)(必須)。
   * @param {string} [coreFields.flow_stage] - 業務流程階段 (例如 AUTH_INIT, PAYMENT_COMPLETED)(必須)。
   * @param {string} [coreFields.event_type] - 業務流程階段 (例如 AUTH_INIT, PAYMENT_COMPLETED)(必須)。
   * @param {object} [metadata={}] - 任意、非標準化的額外詳細資訊。
   */
  constructor(
    {
      level,
      user_id = "unauthenticated",
      provider = "APP",
      flow_stage,
      event_type,
      component_name,
      message,
    },
    metadata = {}
  ) {
    // 檢查強制性欄位
    const request_fields = [
      "message",
      "level",
      "flow_stage",
      "event_type",
      "component_name",
    ];
    const coreFields = arguments[0];
    const empty_fields = request_fields.filter(
      (field_name) => !coreFields[field_name]
    );
    if (empty_fields) {
      const message = `TraceEventPayload: ${empty_fields.join()} are required fields.`;
      throw new Error(message);
    }

    this.name = "TraceEventPayload";

    // 日誌等級
    this.level = level.toLowerCase();

    // --- 核心追蹤屬性 ---
    this.user_id = user_id;
    this.component_name = component_name;
    this.provider = provider;
    this.flow_stage = flow_stage;
    this.event_type = event_type;
    this.message = message;

    // --- 額外資訊 ---
    this.metadata = metadata;
  }
}

/* Exports ---- */

module.exports = {
  TraceEventPayload,
};
