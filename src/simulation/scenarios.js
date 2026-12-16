/**
 * scenarios.js
 * 隔膜式圧力計の状態計算（シミュレーションロジック）
 *
 * ScenarioSimulator は内部状態（封入液残量・堆積物量・ヒステリシス位置）を
 * 時間積分で保持し、step() を毎フレーム呼び出すことで
 * 「実ライン圧力」「指示圧力」「誤差」「点検判定」等を返す。
 */

export const SCENARIOS = {
  normal: {
    id: "normal",
    label: "正常運転",
    description: "圧力に連動して隔膜がたわみ、封入液を介してブルドン管・指針がスムーズに追従する。",
  },
  leak: {
    id: "leak",
    label: "封入液リーク",
    description: "封入液が徐々に減少し、にじみが発生。指示値が実圧より低く誤差を生じる。",
  },
  sediment: {
    id: "sediment",
    label: "隔膜固着・スラリー付着",
    description: "隔膜表面に堆積物が付着し、応答遅れ（ヒステリシス）が増大する。",
  },
  overpressure: {
    id: "overpressure",
    label: "過圧・脈動異常",
    description: "高周波の圧力脈動と過大変形が発生し、危険域の警告が表示される。",
  },
  aging: {
    id: "aging",
    label: "経年劣化（点検あり/なし比較）",
    description: "経過日数に応じて点検の有無による劣化進行の違いを比較再生する。",
  },
};

const MAX_PRESSURE = 2.0; // MPa（スライダー上限と一致させる）

export class ScenarioSimulator {
  constructor() {
    this.time = 0;
    this.fillLevel = 1.0; // 封入液残量 0..1
    this.sedimentLevel = 0; // 隔膜付着量 0..1
    this.stuckPosition = 0; // ヒステリシス込みの指示圧力（遅延追従値）
    this.leakDripPhase = 0;
  }

  reset() {
    this.time = 0;
    this.fillLevel = 1.0;
    this.sedimentLevel = 0;
    this.stuckPosition = 0;
    this.leakDripPhase = 0;
  }

  /**
   * @param {number} dt - 経過時間（秒、timeScale適用後）
   * @param {object} params
   *   scenario: string, linePressure: number(MPa),
   *   agingDays: number, inspected: boolean
   */
  step(dt, params) {
    const { scenario, linePressure } = params;
    this.time += dt;

    let real = linePressure;
    let vibration = 0;
    let dripRate = 0;

    switch (scenario) {
      case "normal":
        break;

      case "leak":
        // 封入液は時間とともに漏れ続ける（下限0）
        this.fillLevel = Math.max(0, this.fillLevel - dt * 0.015);
        dripRate = this.fillLevel < 0.95 ? 1 : 0;
        break;

      case "sediment":
        // スラリー付着が進行し隔膜の可動性を阻害
        this.sedimentLevel = Math.min(1, this.sedimentLevel + dt * 0.02);
        break;

      case "overpressure": {
        // 高周波脈動 + 過大圧力スパイク
        vibration = 0.12 + 0.08 * Math.sin(this.time * 37.0);
        const pulsation = Math.sin(this.time * 46.0) * vibration;
        real = Math.min(MAX_PRESSURE * 1.25, linePressure * 1.3 + pulsation);
        break;
      }

      case "aging": {
        const days = Math.max(0, params.agingDays || 0);
        const inspected = !!params.inspected;
        // 点検ありは劣化速度が緩やか＆上限が抑えられる
        const wear = inspected
          ? Math.min(0.35, (days / 1800) * 0.35)
          : Math.min(1.0, (days / 900) * 1.0);
        this.fillLevel = 1 - wear * 0.5;
        this.sedimentLevel = wear;
        if (!inspected && days > 1200) {
          // 点検なしは末期に脈動も誘発（破損気味）
          vibration = 0.05 * Math.min(1, (days - 1200) / 600);
          real = linePressure + Math.sin(this.time * 30) * vibration;
        }
        break;
      }

      default:
        break;
    }

    // 隔膜〜封入液の伝達係数（リークで低下） と スラリー付着による剛性低下
    const transmission = 0.4 + 0.6 * this.fillLevel;
    const stiffnessPenalty = 1 - this.sedimentLevel * 0.6;
    const target = real * transmission * stiffnessPenalty;

    // ヒステリシス：付着・劣化が大きいほど追従が遅い（指針の遅れ）
    const lagSpeed = 9 - this.sedimentLevel * 7;
    const alpha = 1 - Math.exp(-Math.max(0.3, lagSpeed) * dt);
    this.stuckPosition += (target - this.stuckPosition) * alpha;

    const indicated = this.stuckPosition;
    const error = indicated - real;

    // 点検判定
    let judgment = "正常";
    let warningLevel = 0; // 0:正常 1:要注意 2:危険
    const absError = Math.abs(error);
    if (
      scenario === "overpressure" ||
      absError > 0.3 ||
      this.sedimentLevel > 0.65 ||
      this.fillLevel < 0.35
    ) {
      judgment = "危険";
      warningLevel = 2;
    } else if (absError > 0.1 || this.sedimentLevel > 0.3 || this.fillLevel < 0.7) {
      judgment = "要注意";
      warningLevel = 1;
    }

    return {
      time: this.time,
      real,
      indicated,
      error,
      fillLevel: this.fillLevel,
      sedimentLevel: this.sedimentLevel,
      vibration,
      dripRate,
      judgment,
      warningLevel,
    };
  }
}

export { MAX_PRESSURE };
