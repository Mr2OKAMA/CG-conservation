/**
 * diaphragmGauge.js
 * 隔膜式圧力計（Diaphragm Pressure Gauge）の3Dモデル生成クラス。
 *
 * 構成パーツ（すべて独立したメソッドで変形・回転・色変化・パーティクル制御が可能）:
 *   - プロセス接続部（測定流体の流入口）
 *   - ダイアフラム（隔膜）: 圧力に応じてドーム状に変形
 *   - 封入液室: 半透明メッシュ＋流動パーティクル。リーク時は液位が低下しドリップ粒子が発生
 *   - 隔膜付着物（スラリー堆積層）
 *   - 毛細管（キャピラリーチューブ）: 封入液室とブルドン管ヘッドを接続
 *   - ブルドン管: 指示圧力に応じて曲率（開き角）が変化
 *   - セクターギア／リンク機構: ブルドン管の変位を指針へ伝達
 *   - 文字盤（ダイアル）と指針
 *   - 警告ハイライト: 点検判定に応じて発光色が変化
 *
 * 断面表現: ハウジング・封入液室・ヘッドケースの「外殻」のみに
 * THREE.Plane によるクリッピングを適用し、内部機構は常にフル表示することで
 * 「手前半分をカットした断面モデル」を実現する。
 */

import * as THREE from "three";

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export class DiaphragmGauge {
  /**
   * @param {THREE.Plane} clipPlane - 外殻パーツへ適用する共通クリッピング平面
   */
  constructor(clipPlane) {
    this.group = new THREE.Group();
    this.clipPlane = clipPlane;
    this.clock = 0;

    this._buildMaterials();
    this._buildProcessConnection();
    this._buildDiaphragmAssembly();
    this._buildCapillaryTube();
    this._buildBourdonAndMechanism();
    this._buildDial();
    this._buildWarningHighlight();
    this._buildLiquidParticles();
    this._buildLeakParticles();
    this._buildExteriorShell();

    this.viewMode = "internal";
    this.setViewMode("internal");
  }

  // ---------------------------------------------------------------------
  // マテリアル
  // ---------------------------------------------------------------------
  _buildMaterials() {
    const clip = [this.clipPlane];

    this.mat = {
      steel: new THREE.MeshStandardMaterial({
        color: 0x8d94a0,
        metalness: 0.85,
        roughness: 0.35,
      }),
      housing: new THREE.MeshPhysicalMaterial({
        color: 0x6b7480,
        metalness: 0.6,
        roughness: 0.4,
        clippingPlanes: clip,
        side: THREE.DoubleSide,
      }),
      liquid: new THREE.MeshPhysicalMaterial({
        color: 0x3aa0ff,
        transparent: true,
        opacity: 0.45,
        roughness: 0.1,
        metalness: 0,
        transmission: 0.3,
        clippingPlanes: clip,
        side: THREE.DoubleSide,
      }),
      diaphragm: new THREE.MeshStandardMaterial({
        color: 0xd8dde3,
        metalness: 0.7,
        roughness: 0.3,
        side: THREE.DoubleSide,
      }),
      sediment: new THREE.MeshStandardMaterial({
        color: 0x6b4a2b,
        roughness: 0.95,
        metalness: 0,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      }),
      capillary: new THREE.MeshStandardMaterial({
        color: 0x9aa1ab,
        metalness: 0.8,
        roughness: 0.3,
      }),
      bourdon: new THREE.MeshStandardMaterial({
        color: 0xc9a227,
        metalness: 0.75,
        roughness: 0.3,
      }),
      gear: new THREE.MeshStandardMaterial({
        color: 0xb0b5bb,
        metalness: 0.8,
        roughness: 0.4,
      }),
      dialFace: new THREE.MeshStandardMaterial({
        color: 0xf4f1e8,
        metalness: 0,
        roughness: 0.6,
      }),
      needle: new THREE.MeshStandardMaterial({
        color: 0xd02f2f,
        metalness: 0.3,
        roughness: 0.4,
      }),
      warning: new THREE.MeshBasicMaterial({
        color: 0x00ff00,
        transparent: true,
        opacity: 0,
      }),
      exteriorCase: new THREE.MeshStandardMaterial({
        color: 0x14161a,
        metalness: 0.4,
        roughness: 0.45,
      }),
      exteriorGlass: new THREE.MeshPhysicalMaterial({
        color: 0xeaf6ff,
        metalness: 0,
        roughness: 0.05,
        transmission: 0.95,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      }),
      exteriorStainless: new THREE.MeshStandardMaterial({
        color: 0xd8dde3,
        metalness: 0.9,
        roughness: 0.2,
      }),
    };
  }

  // ---------------------------------------------------------------------
  // プロセス接続部
  // ---------------------------------------------------------------------
  _buildProcessConnection() {
    const g = new THREE.Group();
    g.name = "processConnection";

    const nipple = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 0.45, 24),
      this.mat.steel
    );
    nipple.position.y = -1.55;
    g.add(nipple);

    const hex = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.18, 6),
      this.mat.steel
    );
    hex.position.y = -1.28;
    g.add(hex);

    this.processConnection = g;
    this.group.add(g);
  }

  // ---------------------------------------------------------------------
  // ダイアフラム室一式（ハウジング・ダイアフラム・堆積層・封入液）
  // ---------------------------------------------------------------------
  _buildDiaphragmAssembly() {
    const baseY = -1.15;
    const housingHeight = 0.55;

    // ハウジング（外殻・断面カット対象）
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.42, housingHeight, 32, 1, true),
      this.mat.housing
    );
    housing.position.y = baseY + housingHeight / 2;
    this.diaphragmHousing = housing;
    this.group.add(housing);

    // 封入液（外殻対象・半透明）
    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.38, housingHeight * 0.92, 32),
      this.mat.liquid
    );
    liquid.position.y = baseY + housingHeight / 2;
    this.liquidChamber = liquid;
    this.group.add(liquid);

    // ダイアフラム（ドーム状、圧力で変形。頂点を直接操作するため base y=0 原点のジオメトリ）
    const domeGeo = new THREE.SphereGeometry(0.42, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    domeGeo.translate(0, 0, 0); // 頂点のyは0(赤道)〜0.42(極)
    this._diaphragmBaseGeo = domeGeo;
    const diaphragm = new THREE.Mesh(domeGeo, this.mat.diaphragm);
    diaphragm.rotation.x = Math.PI; // 極が下向きになるよう反転し、たわみ方向を圧力側にする
    diaphragm.position.y = baseY + housingHeight - 0.02;
    this.diaphragm = diaphragm;
    this.diaphragmBaseY = diaphragm.position.y;
    this.group.add(diaphragm);

    // 堆積物レイヤー（隔膜上面に重ねる薄いディスク）
    const sediment = new THREE.Mesh(
      new THREE.CircleGeometry(0.4, 32),
      this.mat.sediment
    );
    sediment.rotation.x = -Math.PI / 2;
    sediment.position.y = diaphragm.position.y + 0.02;
    this.sedimentLayer = sediment;
    this.group.add(sediment);

    this.diaphragmHousingHeight = housingHeight;
    this.diaphragmBaseYRef = baseY;
  }

  // ---------------------------------------------------------------------
  // 毛細管（封入液室 ⇔ ブルドン管ヘッド）
  // ---------------------------------------------------------------------
  _buildCapillaryTube() {
    const points = [
      new THREE.Vector3(0.3, -0.75, 0),
      new THREE.Vector3(0.55, -0.4, 0.05),
      new THREE.Vector3(0.5, 0.05, 0.1),
      new THREE.Vector3(0.25, 0.4, 0.05),
      new THREE.Vector3(0.1, 0.55, 0),
    ];
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = new THREE.TubeGeometry(curve, 32, 0.045, 12, false);
    const tube = new THREE.Mesh(geo, this.mat.capillary);
    this.capillaryTube = tube;
    this.group.add(tube);
  }

  // ---------------------------------------------------------------------
  // ヘッドケース・ブルドン管・ギア／リンク機構
  // ---------------------------------------------------------------------
  _buildBourdonAndMechanism() {
    const headY = 0.95;
    this.headY = headY;

    // ヘッドケース（外殻・断面カット対象）
    const headCase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 0.42, 40, 1, true),
      this.mat.housing
    );
    headCase.rotation.x = Math.PI / 2;
    headCase.position.y = headY;
    this.headCase = headCase;
    this.group.add(headCase);

    // ブルドン管ピボット（固定端）
    this.bourdonPivot = new THREE.Vector3(0.1, headY - 0.3, 0);
    this.bourdonTubeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(this._bourdonCurve(0), 40, 0.04, 8, false),
      this.mat.bourdon
    );
    this.group.add(this.bourdonTubeMesh);
    this._bourdonNorm = 0;
    this._bourdonTip = new THREE.Vector3();

    // リンクアーム（チップ ⇔ セクターギア）
    this.linkArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.03, 1),
      this.mat.gear
    );
    this.group.add(this.linkArm);

    // セクターギア（扇形ギア、ピニオンへ回転を伝達）
    this.sectorGear = new THREE.Group();
    const gearBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.05, 24, 1, false, 0, Math.PI),
      this.mat.gear
    );
    gearBody.rotation.x = Math.PI / 2;
    this.sectorGear.add(gearBody);
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.05), this.mat.gear);
      tooth.position.set(Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0);
      this.sectorGear.add(tooth);
    }
    this.sectorGear.position.set(0.1, headY, 0.28);
    this.group.add(this.sectorGear);

    // ピニオンギア（指針軸と直結・見た目用の小歯車）
    this.pinionGear = new THREE.Group();
    const pinionBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.05, 16),
      this.mat.gear
    );
    pinionBody.rotation.x = Math.PI / 2;
    this.pinionGear.add(pinionBody);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.05), this.mat.gear);
      tooth.position.set(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0);
      this.pinionGear.add(tooth);
    }
    this.pinionGear.position.set(0.1, headY, 0.34);
    this.group.add(this.pinionGear);
  }

  _bourdonCurve(norm) {
    // norm: 0(低圧・巻いた状態) 〜 1(高圧・開いた状態)
    const openAngle = THREE.MathUtils.lerp((210 * Math.PI) / 180, (110 * Math.PI) / 180, clamp01(norm));
    const radius = 0.32;
    const pts = [];
    const segments = 10;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const a = Math.PI - t * openAngle;
      pts.push(
        new THREE.Vector3(
          this.bourdonPivot.x + radius * Math.cos(a) + radius,
          this.bourdonPivot.y + radius * Math.sin(a) * 1.3,
          this.bourdonPivot.z
        )
      );
    }
    this._bourdonTip = pts[pts.length - 1].clone();
    return new THREE.CatmullRomCurve3(pts);
  }

  // ---------------------------------------------------------------------
  // 文字盤・指針
  // ---------------------------------------------------------------------
  _buildDial() {
    const headY = this.headY;
    const dial = new THREE.Group();
    dial.position.set(0.1, headY, 0.42);

    const face = new THREE.Mesh(new THREE.CircleGeometry(0.55, 48), this.mat.dialFace);
    dial.add(face);

    // ゾーン表示（緑/黄/赤の弧）
    const zoneDefs = [
      { color: 0x4caf50, start: -120, end: 40 },
      { color: 0xffc107, start: 40, end: 85 },
      { color: 0xff4d4f, start: 85, end: 120 },
    ];
    zoneDefs.forEach((z) => {
      const thetaStart = THREE.MathUtils.degToRad(z.start - 90);
      const thetaLength = THREE.MathUtils.degToRad(z.end - z.start);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.46, 0.53, 32, 1, thetaStart, thetaLength),
        new THREE.MeshBasicMaterial({ color: z.color, side: THREE.DoubleSide })
      );
      ring.position.z = 0.001;
      dial.add(ring);
    });

    // 目盛り
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const angle = THREE.MathUtils.degToRad(-120 + t * 240 - 90);
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, 0.06, 0.01),
        this.mat.steel
      );
      tick.position.set(Math.cos(angle) * 0.48, Math.sin(angle) * 0.48, 0.005);
      tick.rotation.z = angle + Math.PI / 2;
      dial.add(tick);
    }

    // 指針
    const needle = new THREE.Mesh(
      new THREE.ConeGeometry(0.025, 0.48, 10),
      this.mat.needle
    );
    needle.position.set(0, 0.2, 0.02);
    const needlePivot = new THREE.Group();
    needlePivot.add(needle);
    needlePivot.position.z = 0.015;
    dial.add(needlePivot);
    this.needlePivot = needlePivot;

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16), this.mat.gear);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.02;
    dial.add(hub);

    this.dial = dial;
    this.group.add(dial);
  }

  // ---------------------------------------------------------------------
  // 警告ハイライト（点検判定に応じて発光）
  // ---------------------------------------------------------------------
  _buildWarningHighlight() {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.66, 48),
      this.mat.warning
    );
    ring.position.copy(this.dial.position);
    ring.position.z += 0.001;
    this.warningRing = ring;
    this.group.add(ring);
  }

  // ---------------------------------------------------------------------
  // 封入液の流動パーティクル
  // ---------------------------------------------------------------------
  _buildLiquidParticles() {
    const count = 120;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = Math.random() * 0.35;
      const a = Math.random() * Math.PI * 2;
      positions[i * 3 + 0] = Math.cos(a) * r;
      positions[i * 3 + 1] = -1.0 + Math.random() * 0.4;
      positions[i * 3 + 2] = Math.sin(a) * r;
      seeds[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this._liquidParticleSeeds = seeds;
    this._liquidParticleBase = positions.slice();

    const mat = new THREE.PointsMaterial({
      color: 0x8fd4ff,
      size: 0.02,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    this.liquidParticles = new THREE.Points(geo, mat);
    this.group.add(this.liquidParticles);
  }

  // ---------------------------------------------------------------------
  // リーク時のドリップ（にじみ）パーティクル
  // ---------------------------------------------------------------------
  _buildLeakParticles() {
    const count = 40;
    const positions = new Float32Array(count * 3);
    this._leakVelocities = new Float32Array(count);
    this._leakActive = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 0] = 0.46;
      positions[i * 3 + 1] = -0.95;
      positions[i * 3 + 2] = 0;
      this._leakVelocities[i] = 0.1 + Math.random() * 0.1;
      this._leakActive[i] = -1; // 非アクティブ
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this._leakGeo = geo;
    const mat = new THREE.PointsMaterial({
      color: 0x3aa0ff,
      size: 0.025,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.leakParticles = new THREE.Points(geo, mat);
    this.group.add(this.leakParticles);
  }

  // ---------------------------------------------------------------------
  // 外観モデル（実機の見た目: 黒ケース＋ステンレスフランジ＋直結ネック）
  // 文字盤・指針・警告リング・プロセス接続部は内部/外観の両モードで共用。
  // ---------------------------------------------------------------------
  _buildExteriorShell() {
    const headY = this.headY;
    const x = 0.1; // 文字盤(dial)と中心を揃えるオフセット
    const g = new THREE.Group();
    g.name = "exteriorShell";

    // --- ケース本体（ブルドン管機構を覆う黒いケース） ---
    const caseDepth = 0.5;
    const caseZ = 0.15;
    const caseRadius = 0.62;
    const exteriorCase = new THREE.Mesh(
      new THREE.CylinderGeometry(caseRadius, caseRadius, caseDepth, 40),
      this.mat.exteriorCase
    );
    exteriorCase.rotation.x = Math.PI / 2;
    exteriorCase.position.set(x, headY, caseZ);
    g.add(exteriorCase);

    // --- ガラス窓（文字盤より手前） ---
    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(caseRadius * 0.9, 40),
      this.mat.exteriorGlass
    );
    glass.position.set(x, headY, 0.47);
    g.add(glass);

    // --- ベゼル（ガラス窓の縁） ---
    const bezel = new THREE.Mesh(
      new THREE.RingGeometry(caseRadius * 0.92, caseRadius * 1.04, 48),
      this.mat.exteriorCase
    );
    bezel.position.set(x, headY, 0.48);
    g.add(bezel);

    // --- ケース下端〜フランジを繋ぐ直結ネック ---
    const caseBottomY = headY - caseRadius;
    const flangeY = -0.56;
    const flangeThickness = 0.08;
    const neckTopY = caseBottomY;
    const neckBottomY = flangeY + flangeThickness / 2;
    const neckHeight = Math.max(0.05, neckTopY - neckBottomY);
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, neckHeight, 24),
      this.mat.exteriorStainless
    );
    neck.position.set(x, (neckTopY + neckBottomY) / 2, caseZ);
    g.add(neck);

    // --- ダイアフラムハウジング本体（密閉ケース、断面カットなし） ---
    const housingHeight = this.diaphragmHousingHeight;
    const housingBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.42, housingHeight, 32),
      this.mat.exteriorStainless
    );
    housingBody.position.set(x, this.diaphragmBaseYRef + housingHeight / 2, 0);
    g.add(housingBody);

    // --- フランジ＋六角ボルト（画像のような直結シール形状） ---
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, flangeThickness, 48),
      this.mat.exteriorStainless
    );
    flange.position.set(x, flangeY, 0);
    g.add(flange);

    const boltCount = 6;
    for (let i = 0; i < boltCount; i++) {
      const a = (i / boltCount) * Math.PI * 2;
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.1, 6),
        this.mat.exteriorStainless
      );
      bolt.position.set(
        x + Math.cos(a) * 0.52,
        flangeY,
        Math.sin(a) * 0.52
      );
      g.add(bolt);
    }

    this.exteriorShell = g;
    this.group.add(g);
  }

  /**
   * 表示モードを切り替える（"internal" = 断面構造 / "exterior" = 実機外観）。
   * 文字盤・指針・警告リング・プロセス接続部・リークしぶきは両モード共通で表示する。
   */
  setViewMode(mode) {
    const exterior = mode === "exterior";
    this.viewMode = exterior ? "exterior" : "internal";

    const internalOnly = [
      this.diaphragmHousing,
      this.liquidChamber,
      this.sedimentLayer,
      this.diaphragm,
      this.capillaryTube,
      this.headCase,
      this.bourdonTubeMesh,
      this.linkArm,
      this.sectorGear,
      this.pinionGear,
      this.liquidParticles,
    ];
    internalOnly.forEach((obj) => {
      if (obj) obj.visible = !exterior;
    });

    if (this.exteriorShell) this.exteriorShell.visible = exterior;
  }

  // =======================================================================
  // パーツ独立制御メソッド
  // =======================================================================

  /** ダイアフラムのたわみ量を設定 (-1.0 〜 1.0 目安、通常0〜1) */
  setDiaphragmDeflection(norm) {
    const n = THREE.MathUtils.clamp(norm, -0.3, 1.2);
    const bulge = THREE.MathUtils.lerp(0.15, 1.35, clamp01((n + 0.3) / 1.5));
    this.diaphragm.scale.set(1, bulge, 1);
    this.sedimentLayer.position.y = this.diaphragmBaseY + bulge * 0.015;
  }

  /** 隔膜表面の堆積物レベルを設定 (0〜1) */
  setSedimentLevel(level) {
    const v = clamp01(level);
    this.mat.sediment.opacity = v * 0.9;
    this.sedimentLayer.scale.set(1 + v * 0.1, 1 + v * 0.1, 1);
  }

  /** 封入液の残量レベルを設定 (0〜1)。減少すると液位が下がり色が薄くなる */
  setFillLevel(level) {
    const v = clamp01(level);
    this.liquidChamber.scale.y = 0.2 + v * 0.8;
    this.liquidChamber.position.y =
      this.diaphragmBaseYRef + this.diaphragmHousingHeight / 2 - (1 - v) * 0.15;
    this.mat.liquid.opacity = 0.25 + v * 0.35;
  }

  /** リークのドリップ粒子発生率を設定 (0=停止、1以上で活発) */
  setLeakDripRate(rate) {
    this._leakDripRate = Math.max(0, rate);
  }

  /** ブルドン管の曲率（0:低圧/巻き 〜 1:高圧/開き）とリンク機構を更新 */
  setBourdonCurvature(norm) {
    const n = clamp01(norm);
    this._bourdonNorm = n;
    const curve = this._bourdonCurve(n);
    this.bourdonTubeMesh.geometry.dispose();
    this.bourdonTubeMesh.geometry = new THREE.TubeGeometry(curve, 40, 0.04, 8, false);

    // リンクアーム: チップとセクターギア間を接続
    const tip = this._bourdonTip;
    const gearPos = this.sectorGear.position;
    const mid = tip.clone().add(gearPos).multiplyScalar(0.5);
    const dist = tip.distanceTo(gearPos);
    this.linkArm.position.copy(mid);
    this.linkArm.scale.z = Math.max(0.001, dist);
    this.linkArm.lookAt(gearPos);

    this.setGearRotation(n);
  }

  /** セクターギア／ピニオンギアの回転角を設定 (0〜1) */
  setGearRotation(norm) {
    const n = clamp01(norm);
    this.sectorGear.rotation.y = THREE.MathUtils.lerp(-0.5, 0.5, n);
    this.pinionGear.rotation.z = THREE.MathUtils.lerp(-4.5, 4.5, n);
  }

  /** 指針の角度を指示圧力の正規化値 (0〜1, 0=最小目盛 1=最大目盛) で設定 */
  setNeedleAngle(norm) {
    const n = THREE.MathUtils.clamp(norm, -0.1, 1.2);
    const deg = THREE.MathUtils.lerp(-120, 120, n);
    this.needlePivot.rotation.z = THREE.MathUtils.degToRad(-deg);
  }

  /** 点検判定の警告レベルを設定 (0:正常 1:要注意 2:危険) */
  setWarningLevel(level) {
    const colors = [0x00ff00, 0xffb347, 0xff4d4f];
    const opacities = [0, 0.55, 0.85];
    const idx = THREE.MathUtils.clamp(Math.round(level), 0, 2);
    this.mat.warning.color.setHex(colors[idx]);
    this._warningTargetOpacity = opacities[idx];
    this._warningLevel = idx;
  }

  /** 振動（脈動異常）の振幅を設定。ハウジング全体を微小シェイクさせる */
  setVibration(amplitude) {
    this._vibrationAmplitude = Math.max(0, amplitude);
  }

  // =======================================================================
  // フレーム更新
  // =======================================================================
  update(dt, state) {
    this.clock += dt;

    const normReal = clamp01(state.real / 2.0);
    const normIndicated = clamp01(state.indicated / 2.0);

    this.setDiaphragmDeflection(normReal);
    this.setSedimentLevel(state.sedimentLevel);
    this.setFillLevel(state.fillLevel);
    this.setLeakDripRate(state.dripRate || 0);
    this.setBourdonCurvature(normIndicated);
    this.setNeedleAngle(normIndicated);
    this.setWarningLevel(state.warningLevel);
    this.setVibration(state.vibration || 0);

    // 警告発光のフェード
    const targetOp = this._warningTargetOpacity ?? 0;
    this.mat.warning.opacity += (targetOp - this.mat.warning.opacity) * Math.min(1, dt * 6);
    if (this._warningLevel === 2) {
      const pulse = 0.6 + 0.4 * Math.sin(this.clock * 10);
      this.mat.warning.opacity = targetOp * pulse;
    }

    // 振動（脈動）: 筐体全体を微小シェイク
    if (this._vibrationAmplitude > 0) {
      this.group.position.x = Math.sin(this.clock * 55) * this._vibrationAmplitude * 0.01;
      this.group.position.y = Math.cos(this.clock * 61) * this._vibrationAmplitude * 0.008;
    } else {
      this.group.position.x *= 0.9;
      this.group.position.y *= 0.9;
    }

    this._updateLiquidParticles(dt);
    this._updateLeakParticles(dt);
  }

  _updateLiquidParticles(dt) {
    const posAttr = this.liquidParticles.geometry.getAttribute("position");
    const base = this._liquidParticleBase;
    const seeds = this._liquidParticleSeeds;
    const fillScaleY = this.liquidChamber.scale.y;
    for (let i = 0; i < seeds.length; i++) {
      seeds[i] += dt * (0.8 + (i % 5) * 0.1);
      const bx = base[i * 3 + 0];
      const by = base[i * 3 + 1];
      const bz = base[i * 3 + 2];
      posAttr.array[i * 3 + 0] = bx + Math.sin(seeds[i]) * 0.02;
      posAttr.array[i * 3 + 1] = (by + 1.0) * fillScaleY - 1.0 + Math.sin(seeds[i] * 1.3) * 0.01;
      posAttr.array[i * 3 + 2] = bz + Math.cos(seeds[i]) * 0.02;
    }
    posAttr.needsUpdate = true;
  }

  _updateLeakParticles(dt) {
    const rate = this._leakDripRate || 0;
    const posAttr = this._leakGeo.getAttribute("position");
    const n = this._leakActive.length;
    if (rate > 0 && Math.random() < rate * dt * 20) {
      // 新しい滴を1個アクティブ化
      for (let i = 0; i < n; i++) {
        if (this._leakActive[i] < 0) {
          this._leakActive[i] = 0;
          posAttr.array[i * 3 + 0] = 0.46 + (Math.random() - 0.5) * 0.05;
          posAttr.array[i * 3 + 1] = -0.9;
          posAttr.array[i * 3 + 2] = (Math.random() - 0.5) * 0.3;
          break;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      if (this._leakActive[i] >= 0) {
        posAttr.array[i * 3 + 1] -= this._leakVelocities[i] * dt;
        if (posAttr.array[i * 3 + 1] < -1.6) {
          this._leakActive[i] = -1;
          posAttr.array[i * 3 + 1] = -0.9;
        }
      }
    }
    posAttr.needsUpdate = true;
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
