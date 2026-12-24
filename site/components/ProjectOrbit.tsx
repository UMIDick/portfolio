"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type * as T from "three";
import { isRecentArrival, markArrival } from "@/lib/arrival";
import { idlePause, isBusy, markBusy } from "@/lib/idle";
import { whenGpuWarm } from "@/lib/gpu-warm";
import type { ModelSource } from "@/lib/types";
import type { ModelScene } from "./modelScene";
import styles from "./ProjectCards.module.css";

/**
 * 3D-макеты проектов на месте карточек главной (вариант 2, 15.12.2026).
 *
 * Каждый проект — тот же макет, что на странице проекта (modelScene: плита-карточка
 * и здание), медленно поворачивается вокруг своей оси; фазы и скорости у карточек
 * разные — макеты не крутятся синхронно. Холст ОДИН на всю раскладку (общий
 * WebGL-рендерер сайта): каждая карточка рисуется в свой квадрат (viewport + scissor),
 * со своей камерой. Сцены — из общего кэша: макет, собранный здесь, страница
 * проекта берёт готовым.
 *
 * Карточка «оживает» из плоской иконки: камера строго сверху (3D-плита совпадает
 * с картинкой 1:1), плита ложится, из плана «печатается» здание — как на странице
 * проекта, только быстрее. Нажатие — обратная анимация (здание разбирается,
 * плита поднимается в плоскую иконку), затем прежний переход proj-open: плоская
 * иконка (ProjectIcon) перелетает на страницу проекта, где макет снова ложится.
 * При возврате (proj-close) иконка прилетает в свою плоскую карточку, и после
 * перехода карточки снова оживают.
 *
 * Название — HTML-подпись (.cap) на тех же местах, что на значке:
 * на вращающейся плите текст половину оборота стоял бы вверх ногами.
 *
 * Без 3D (≤760 px, нет WebGL, ошибка загрузки) остаются плоские карточки.
 * Вращение стоит вне экрана, во вкладке в фоне и при prefers-reduced-motion.
 */

const FOV = 24;
const NEAR = 0.05;
const FAR = 20;
/** Наклон камеры (от вертикали) — как у готового макета на странице проекта (FINAL_POLAR). */
const POLAR = 0.95;
/** Угол, с которого начинается вращение (у первой ожившей карточки). */
const AZIMUTH = -0.62;
/** Оборот, мс (★ 52 с: на странице проекта автоповорот — 52–67 с). Все карточки вращаются
 *  синхронно (правка владельца 16.12): один общий угол spin, одна скорость, без сдвига фазы. */
const TURN_MS = 52000;
const SPIN_SPEED = (2 * Math.PI) / TURN_MS;

/** Поле вокруг квадрата карточки, в котором ещё можно рисовать (тень, подъём), — доля карточки. */
const PAD = 0.12;
/** Полосы подписей на карточке (доли стороны): название сверху, номера листов снизу. */
const BAND_TOP = 0.15;
const BAND_BOTTOM = 0.15;
const SIDE = 0.03;
/** Одна плита для всех макетов (просьба владельца 15.12): камера общая — плита стоит в каждой
 *  карточке одинаково, а здание масштабируется под неё. Общий кадр рассчитан на плиту и
 *  «условное здание» высотой FRAME_H (в сторонах плиты) с основанием FOOT. */
const FRAME_H = 0.5;
/** Наибольший размер плана здания на плите (доля стороны): одинаковое поле по краю. */
const FOOT = 0.7;

/** Наведение (правка владельца 15.12): плита и камера стоят на месте, само здание становится крупнее
 *  на HOVER_GROW (от основания) и приподнимается над плитой на HOVER_RISE (в сторонах плиты); сцена светлеет. */
const HOVER_GROW = 0.08;
const HOVER_RISE = 0.03;
const HOVER_LIGHT = 0.22;
/** Соседние макеты при наведении на один — чуть темнее (как прежнее «отступание» карточек). */
const DIM_LIGHT = 0.16;
const HOVER_EASE = 140;

/** Оживание: плита ложится за LIE_TIME, «печать» здания — с PRINT_START за PRINT_TIME. */
const LIE_TIME = 1100;
const PRINT_START = 350;
const PRINT_TIME = 1700;
/** Пока плита ложится, рисунок плана вместе со зданием уменьшается под общую плиту и переезжает
 *  в её центр; «печать» идёт уже из уменьшенного плана. */
const CENTER_START = 0;
const CENTER_TIME = LIE_TIME * 0.6;
/** Обратная анимация перед переходом на страницу проекта. */
const FOLD_UNBUILD = 450;
const FOLD_CAMERA = 600;
const FOLD_TOTAL = 750;
/** …рисунок плана возвращается к масштабу значка (1:1), пока камера уходит наверх. */
const FOLD_RESCALE_START = 200;
const FOLD_RESCALE = 500;

/** Плотность контактной тени под плитой. */
const CONTACT_OPACITY = 0.55;
const SHADOW_RAMP = 0.15;
const GLOW = 0.6;

/** Кадры не чаще (мониторы 120–165 Гц — через кадр). */
const FRAME_MIN = 11.5;
/** Средний кадр дольше — снижаем плотность пикселей (не ниже доли MIN_DPR_SCALE). */
const SLOW_FRAME = 24;
const MIN_DPR_SCALE = 0.5;
/** Ждём конца перехода proj-close (ViewTransitionScroll: 1100 мс), прежде чем оживлять. */
const RETURN_HOLD = 1200;
/** …и оживляем карточки по очереди с этим шагом, мс. */
const RETURN_STEP = 220;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type Pose = { r: number; polar: number; az: number; cx: number; cy: number };
type Fit = { r: number; cx: number; cy: number; rTop: number; W: number };
type Mode = "flat" | "unfold" | "live" | "fold";

interface Card {
  index: number;
  el: HTMLAnchorElement;
  src: ModelSource;
  model: ModelScene | null;
  cam: T.PerspectiveCamera | null;
  fit: Fit | null;
  centerShift: T.Vector3 | null;
  /** Масштаб здания на плите (у готового макета): план — до FOOT, высокие — до подписи сверху. */
  scale: number;
  /** Высота «печати» в единицах здания (до масштаба). */
  hModel: number;
  lights: { light: T.Light; base: number }[];
  contact: T.Mesh | null;
  mode: Mode;
  t0: number;
  /** Текущий угол поворота (у живой — общий spin). */
  az: number;
  /** Угол плоского значка (кратный обороту), с которого карточка ложится к общему углу. */
  topAz: number;
  hover: number;
  hoverTarget: boolean;
  dim: number;
  /** Поза в начале обратной анимации. */
  from: Pose | null;
  h0: number;
  c0: number;
  centerK: number;
  shadowTick: number;
  shadowDirty: boolean;
  onFolded: (() => void) | null;
  /** Квадрат отрисовки на холсте, CSS px (левый верх и сторона). */
  vx: number;
  vy: number;
  vs: number;
  cell: number;
  requested: number;
}

/** Раньше этого времени от загрузки (мс) движок 3D не запускаем: играет интро. */
const INTRO_DONE = 2800;
/** Модуль сцены (three.js) — общий для всех монтирований главной: при возврате не ждём простоя. */
let sceneModule: typeof import("./modelScene") | null = null;
/** Масштаб здания и сдвиг к центру плиты — по слагу: от размера карточки не зависят, при возврате
 *  на главную их не пересчитываем (пять вписываний — десятки миллисекунд). */
const fitCache = new Map<string, { scale: number; shift: [number, number, number] }>();
/** Общий кадр (камера) всех карточек: от макетов не зависит. */
let commonFit: Fit | null = null;

declare global {
  interface Window {
    /** Замеры для scripts/perf (кадры, загрузка макетов). */
    __orbitStats?: {
      frames: number;
      drawMs: number;
      load: Record<string, number>;
      /** Масштаб здания на общей плите, по слагу. */
      scale?: Record<string, number>;
      /** Углы поворота карточек (у живых — число, иначе режим). */
      angles?: () => (number | string)[];
      unfold: Record<string, number>;
      dpr: number;
      /** Где сейчас загрузка (для отладки замеров). */
      stage?: string;
      busy?: boolean;
    };
  }
}

export default function ProjectOrbit({ models }: { models: ModelSource[] }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const key = JSON.stringify(models);

  useEffect(() => {
    const host = hostRef.current;
    const grid = host?.parentElement;
    if (!host || !grid) return;
    // ?flat — плоские карточки, как в варианте 1 (для сравнения в замерах scripts/perf/orbit.mjs)
    if (new URLSearchParams(window.location.search).has("flat")) return;
    const sources = JSON.parse(key) as ModelSource[];
    const wide = window.matchMedia("(min-width: 761px)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stagger = grid.closest<HTMLElement>("[data-stagger]");
    // После возврата со страницы проекта ждём, пока доиграет перелёт иконки
    const holdUntil = isRecentArrival("proj-close") ? performance.now() + RETURN_HOLD : 0;

    const stats = (window.__orbitStats ??= { frames: 0, drawMs: 0, load: {}, unfold: {}, dpr: 0 });

    let mod: typeof import("./modelScene") | null = null;
    let disposed = false;
    let visible = false;
    let near = false;
    let leaving = false;
    let raf = 0;
    let lastNow = 0;
    /** Общий угол вращения всех карточек: идёт, пока на экране есть живые макеты. */
    let spin = AZIMUTH;
    let drawnFrame = -1;
    let shadowTurn = 0;
    let dirty = true;
    let hostW = 1;
    let hostH = 1;
    let dprScale = 1;
    let avgFrame = 0;
    let slowCount = 0;
    let lastAdapt = 0;
    let contactTex: T.Texture | null = null;
    let contactGeo: T.BufferGeometry | null = null;

    const links = [...grid.querySelectorAll<HTMLAnchorElement>(':scope > a[data-nav="proj-open"]')];
    const cards: Card[] = links.flatMap((el, index) => {
      const slug = el.getAttribute("href")?.split("/").pop();
      const src = sources.find((s) => s.slug === slug);
      if (!src) return [];
      return [
        {
          index,
          el,
          src,
          model: null,
          cam: null,
          fit: null,
          centerShift: null,
          scale: 1,
          hModel: 0,
          lights: [],
          contact: null,
          mode: "flat" as Mode,
          t0: 0,
          az: AZIMUTH,
          topAz: 0,
          hover: 0,
          hoverTarget: false,
          dim: 0,
          from: null,
          h0: 0,
          c0: 0,
          centerK: 0,
          shadowTick: 0,
          shadowDirty: false,
          onFolded: null,
          vx: 0,
          vy: 0,
          vs: 1,
          cell: 1,
          requested: 0,
        },
      ];
    });
    // Для замеров (scripts/perf): углы карточек сейчас — у живых должны совпадать
    stats.angles = () => cards.map((c) => (c.mode === "live" ? +c.az.toFixed(5) : c.mode));

    // ── Раскладка: холст покрывает сетку с полем PAD вокруг каждой карточки ──
    const layout = () => {
      if (!mod || !cards.length) return;
      const cell = cards[0].el.offsetWidth || 1;
      const pad = Math.round(cell * PAD);
      host.style.inset = `${-pad}px`;
      hostW = Math.max(1, grid.clientWidth + 2 * pad);
      hostH = Math.max(1, grid.clientHeight + 2 * pad);
      for (const c of cards) {
        c.cell = c.el.offsetWidth || cell;
        c.vs = c.cell + 2 * Math.round(c.cell * PAD);
        // Левый верх квадрата отрисовки в координатах холста: смещение карточки в сетке
        // (offsetLeft/Top — по раскладке, без transform каскада) минус поле, плюс поле холста
        c.vx = c.el.offsetLeft + pad - Math.round(c.cell * PAD);
        c.vy = c.el.offsetTop + pad - Math.round(c.cell * PAD);
        c.model?.setLineDetail(c.cell);
      }
      stats.dpr = Math.min(window.devicePixelRatio, mod.MAX_DPR) * dprScale;
      mod.sizeCanvas(hostW, hostH, stats.dpr);
      dirty = true;
    };

    // ── Вписывание (в долях стороны карточки, от размера не зависит) ──
    // Кадр общий для всех карточек: плита одна и та же (размер, место, наклон камеры).
    // Каждое здание масштабируется под эту плиту — buildingScale.
    const W = 1 + 2 * PAD;
    const tanHalf = Math.tan((FOV * Math.PI) / 360);
    const availW = 1 - 2 * SIDE;
    const availH = 1 - BAND_TOP - BAND_BOTTOM;
    const platePoints = (THREE: typeof import("three")) => {
      const pts: T.Vector3[] = [];
      const h = 0.5;
      const rr = mod!.CARD_RADIUS;
      for (const [sx, sz] of [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ]) {
        for (let k = 0; k <= 6; k++) {
          const a = (k / 6) * (Math.PI / 2);
          const x = sx * (h - rr + rr * Math.cos(a));
          const z = sz * (h - rr + rr * Math.sin(a));
          pts.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, -mod!.CARD_DEPTH, z));
        }
      }
      return pts;
    };
    /** Габариты точек на экране при любом повороте (12 углов) и «под курсором», в долях карточки. */
    const extents = (THREE: typeof import("three"), pts: T.Vector3[], radius: number) => {
      const probe = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR);
      probe.updateProjectionMatrix();
      const sph = new THREE.Spherical();
      const v = new THREE.Vector3();
      let x0 = Infinity;
      let x1 = -Infinity;
      let y0 = Infinity;
      let y1 = -Infinity;
      // Камера при наведении не двигается — наведённое здание проверяется своими точками (hoverRoof)
      for (let k = 0; k < 12; k++) {
        sph.set(radius, POLAR, (k * Math.PI) / 6);
        probe.position.setFromSpherical(sph);
        probe.lookAt(0, 0, 0);
        probe.updateMatrixWorld();
        for (const p of pts) {
          v.copy(p).project(probe);
          if (v.x < x0) x0 = v.x;
          if (v.x > x1) x1 = v.x;
          if (v.y < y0) y0 = v.y;
          if (v.y > y1) y1 = v.y;
        }
      }
      // y вниз, от левого верха квадрата отрисовки
      return { x0: ((x0 + 1) / 2) * W, x1: ((x1 + 1) / 2) * W, y0: ((1 - y1) / 2) * W, y1: ((1 - y0) / 2) * W };
    };
    /** Общий кадр: плита и условное здание FRAME_H × FOOT целиком между подписями. */
    const frameFit = (THREE: typeof import("three")): Fit => {
      if (commonFit) return commonFit;
      const rTop = W / (2 * tanHalf);
      const pts = platePoints(THREE);
      // Условное здание — как под курсором (крупнее и приподнято): наведение не заходит на подписи
      const g = 1 + HOVER_GROW;
      for (const x of [-FOOT / 2, FOOT / 2])
        for (const z of [-FOOT / 2, FOOT / 2]) pts.push(new THREE.Vector3(x * g, FRAME_H * g + HOVER_RISE, z * g));
      const fits = (r: number) => {
        const e = extents(THREE, pts, r);
        return e.x1 - e.x0 <= availW && e.y1 - e.y0 <= availH;
      };
      let r = rTop;
      if (!fits(r)) {
        let lo = rTop;
        let hi = rTop * 2;
        while (!fits(hi) && hi < rTop * 1e3) hi *= 2;
        for (let i = 0; i < 22; i++) {
          const mid = (lo + hi) / 2;
          if (fits(mid)) hi = mid;
          else lo = mid;
        }
        r = hi;
      }
      const e = extents(THREE, pts, r);
      // Центр габаритов — в центр свободного места между подписями
      const cx = W / 2 + (W / 2 - (e.x0 + e.x1) / 2);
      const cy = W / 2 + (PAD + BAND_TOP + availH / 2 - (e.y0 + e.y1) / 2);
      commonFit = { r, cx, cy, rTop, W };
      return commonFit;
    };
    /** Масштаб здания на общей плите: план — до FOOT (одинаковое поле по краю); если так здание
     *  не помещается между подписями (высокие башни), — меньше, пока не поместится. */
    const buildingScale = (THREE: typeof import("three"), model: ModelScene, shift: T.Vector3, bbox: T.Box3, fit: Fit) => {
      const ext = bbox.isEmpty() ? 1 : Math.max(bbox.max.x - bbox.min.x, bbox.max.z - bbox.min.z, 1e-3);
      const sFoot = FOOT / ext;
      const plate = platePoints(THREE);
      const ring = model.roofRing;
      const step = Math.max(1, Math.ceil(ring.length / 160));
      const roof: [number, number][] = [];
      for (let i = 0; i < ring.length; i += step) roof.push([ring[i][0] + shift.x, ring[i][1] + shift.z]);
      const dx = fit.cx - W / 2;
      const dy = fit.cy - W / 2;
      const fits = (sc: number) => {
        // Крыша — как под курсором (крупнее на HOVER_GROW и выше на HOVER_RISE): так она выше всего
        const s = sc * (1 + HOVER_GROW);
        const pts = plate.concat(roof.map(([x, z]) => new THREE.Vector3(x * s, model.totalH * s + HOVER_RISE, z * s)));
        const e = extents(THREE, pts, fit.r);
        return (
          e.x0 + dx >= PAD + SIDE - 1e-4 &&
          e.x1 + dx <= PAD + 1 - SIDE + 1e-4 &&
          e.y0 + dy >= PAD + BAND_TOP - 1e-4 &&
          e.y1 + dy <= PAD + 1 - BAND_BOTTOM + 1e-4
        );
      };
      if (fits(sFoot)) return sFoot;
      let lo = 0;
      let hi = sFoot;
      for (let i = 0; i < 16; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
      return lo;
    };

    /** Мягкая тень под плитой: размытый скруглённый квадрат (видна при наклоне и подъёме). */
    const contactMesh = (THREE: typeof import("three")) => {
      if (!contactTex) {
        const c = document.createElement("canvas");
        c.width = c.height = 256;
        const ctx = c.getContext("2d")!;
        ctx.filter = "blur(14px)";
        ctx.fillStyle = "#000";
        const s = 256 / 1.5;
        const o = (256 - s) / 2;
        ctx.beginPath();
        ctx.roundRect(o, o, s, s, s * mod!.CARD_RADIUS);
        ctx.fill();
        contactTex = new THREE.CanvasTexture(c);
        contactGeo = new THREE.PlaneGeometry(1.5, 1.5);
        contactGeo.rotateX(-Math.PI / 2);
      }
      const m = new THREE.Mesh(
        contactGeo!,
        new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0 }),
      );
      m.renderOrder = -1;
      m.position.y = -mod!.CARD_DEPTH - 0.006;
      return m;
    };

    const attach = (c: Card, model: ModelScene) => {
      if (!mod || c.model) return;
      const THREE = mod.THREE;
      c.model = model;
      model.building.position.set(0, 0, 0);
      model.building.scale.setScalar(1);
      c.fit = frameFit(THREE);
      const known = fitCache.get(c.src.slug);
      if (known) {
        c.centerShift = new THREE.Vector3(...known.shift);
        c.scale = known.scale;
      } else {
        // Сдвиг, ставящий здание центром в центр плиты (как setCenter на странице проекта)
        model.building.updateMatrixWorld(true);
        const bbox = new THREE.Box3().setFromObject(model.building);
        c.centerShift = bbox.isEmpty()
          ? new THREE.Vector3()
          : new THREE.Vector3(-(bbox.min.x + bbox.max.x) / 2, 0, -(bbox.min.z + bbox.max.z) / 2);
        c.scale = buildingScale(THREE, model, c.centerShift, bbox, c.fit);
        fitCache.set(c.src.slug, { scale: c.scale, shift: [c.centerShift.x, c.centerShift.y, c.centerShift.z] });
      }
      stats.scale ??= {};
      stats.scale[c.src.slug] = +c.scale.toFixed(3);
      c.cam = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR);
      c.lights = [];
      model.scene.traverse((o) => {
        const l = o as T.Light;
        if (l.isLight) c.lights.push({ light: l, base: l.intensity });
      });
      c.contact = contactMesh(THREE);
      model.scene.add(c.contact);
      model.setLineDetail(c.cell);
      stats.load[c.src.slug] = Math.round(performance.now() - c.requested);
    };

    /** Вернуть сцену в общий кэш таким, каким её ждёт страница проекта. */
    const detach = (c: Card) => {
      const m = c.model;
      if (!m) return;
      for (const { light, base } of c.lights) light.intensity = base;
      if (c.contact) {
        m.scene.remove(c.contact);
        (c.contact.material as T.Material).dispose();
      }
      m.building.position.set(0, 0, 0);
      m.building.scale.setScalar(1);
      m.scan.position.set(0, 0, 0);
      m.scan.scale.setScalar(1);
      m.reset();
      c.model = null;
      c.contact = null;
      c.lights = [];
    };

    const setFlat = (c: Card) => {
      c.mode = "flat";
      delete c.el.dataset.live;
    };

    // ── Позы камеры ──
    const topPose = (c: Card, az = c.az): Pose => ({
      r: c.fit!.rTop,
      polar: 0.0005,
      // К ближайшему «нулевому» углу: надписи значка стоят прямо
      az: Math.round(az / (2 * Math.PI)) * 2 * Math.PI,
      cx: c.fit!.W / 2,
      cy: c.fit!.W / 2,
    });
    const livePose = (c: Card): Pose => ({
      r: c.fit!.r,
      polar: POLAR,
      az: c.az,
      cx: c.fit!.cx,
      cy: c.fit!.cy,
    });
    const mix = (a: Pose, b: Pose, t: number): Pose => ({
      // Размер на экране ∝ 1/расстояние — ведём его линейно
      r: 1 / lerp(1 / a.r, 1 / b.r, t),
      polar: lerp(a.polar, b.polar, t),
      az: lerp(a.az, b.az, t),
      cx: lerp(a.cx, b.cx, t),
      cy: lerp(a.cy, b.cy, t),
    });
    let sph: T.Spherical | null = null;
    const applyPose = (c: Card, p: Pose) => {
      const cam = c.cam!;
      const W = c.fit!.W;
      cam.aspect = 1;
      cam.setViewOffset(W, W, W / 2 - p.cx, W / 2 - p.cy, W, W);
      cam.updateProjectionMatrix();
      sph ??= new mod!.THREE.Spherical();
      sph.set(p.r, p.polar, p.az);
      cam.position.setFromSpherical(sph);
      cam.lookAt(0, 0, 0);
    };

    /** Масштаб здания при переезде к центру: 1 у плоской иконки (план 1:1), c.scale у готового. */
    const scaleAt = (c: Card) => lerp(1, c.scale, c.centerK);
    /** Масштаб и подъём здания с наведением (плита и рисунок плана на ней не меняются). */
    const buildScale = (c: Card) => scaleAt(c) * (1 + HOVER_GROW * c.hover);
    const buildRise = (c: Card) => HOVER_RISE * c.hover;
    const setCenter = (c: Card, k: number) => {
      c.centerK = k;
      const m = c.model!;
      const sc = scaleAt(c);
      const s = buildScale(c);
      // Центр плана остаётся в центре плиты и при масштабе
      m.building.scale.setScalar(s);
      m.building.position.copy(c.centerShift!).multiplyScalar(k * s);
      m.building.position.y = buildRise(c);
      // Светящийся контур «печати» — вместе со зданием
      m.scan.scale.set(s, 1, s);
      m.scan.position.x = m.building.position.x;
      m.scan.position.z = m.building.position.z;
      // Рисунок плана — часть плиты: наведение его не трогает
      m.setPlateTransform(sc, c.centerShift!.x * k * sc, c.centerShift!.z * k * sc);
      setBuild(c, c.hModel, m.scanMat.opacity / GLOW);
    };
    /** h — высота «печати» в единицах здания; плоскость среза — в мировых (здание масштабировано). */
    const setBuild = (c: Card, h: number, glow: number) => {
      const m = c.model!;
      c.hModel = h;
      const s = buildScale(c);
      const rise = buildRise(c);
      const hw = h * s + rise;
      m.floor.constant = 0.0003 - rise;
      m.clip.constant = h <= 0 ? -0.001 : hw + 0.0005;
      const low = h < m.totalH * SHADOW_RAMP;
      if (h <= 0 || (!low && (++c.shadowTick % 3 === 0 || h >= m.totalH))) c.shadowDirty = true;
      m.scan.position.y = Math.max(rise, Math.min(hw, m.totalH * s + rise));
      m.setShadowStrength(h / (m.totalH * SHADOW_RAMP));
      m.scanMat.opacity = glow * GLOW;
    };
    /** Мягкая тень под плитой — плита при наведении не двигается, тень тоже. */
    const setContact = (c: Card, k: number) => {
      if (!c.contact) return;
      const mat = c.contact.material as T.MeshBasicMaterial;
      mat.opacity = CONTACT_OPACITY * k;
      c.contact.visible = mat.opacity > 0.002;
    };

    const goLive = (c: Card, now: number) => {
      const m = c.model!;
      c.mode = "live";
      setBuild(c, m.totalH + 1, 0);
      c.shadowDirty = true;
      m.setLabels(0);
      m.setPlate(0);
      m.setLineFade(1);
      m.setShadowStrength(1);
      m.setCutaway(false);
      setCenter(c, 1);
      setContact(c, 1);
    };

    const startUnfold = (c: Card, now: number) => {
      const m = c.model!;
      // Первая оживающая карточка (никто не крутится — первый вход или возврат со страницы проекта)
      // задаёт общий угол заново: все ложатся к нему с небольшим поворотом, как раньше
      if (!cards.some((o) => o !== c && (o.mode === "live" || o.mode === "unfold"))) spin = AZIMUTH;
      // Плоский значок — с надписями прямо: ближайший целый оборот к углу, где плита ляжет
      c.topAz = Math.round((spin + (reduced ? 0 : SPIN_SPEED * LIE_TIME)) / (2 * Math.PI)) * 2 * Math.PI;
      m.reset();
      c.centerK = 0;
      c.hModel = 0;
      m.building.scale.setScalar(1);
      m.scan.position.set(0, 0, 0);
      m.scan.scale.setScalar(1);
      c.mode = "unfold";
      c.t0 = now;
      c.el.dataset.live = "";
      delete c.el.dataset.fold;
      setContact(c, 0);
      if (reduced) goLive(c, now);
      stats.unfold[c.src.slug] = Math.round(now);
    };

    const stepUnfold = (c: Card, now: number) => {
      const m = c.model!;
      const t = now - c.t0;
      const lie = easeInOut(clamp01(t / LIE_TIME));
      // Ложится прямо к общему углу (он идёт и во время укладки): к концу укладки скорость поворота
      // та же, что у остальных, — без разгона и без догоняния
      c.az = spin;
      applyPose(c, mix({ ...topPose(c), az: c.topAz }, livePose(c), lie));
      // Надписи значка гаснут в первой половине укладки (их место занимают HTML-подписи)
      m.setLabels(1 - easeInOut(clamp01(t / (LIE_TIME * 0.45))));
      const b = clamp01((t - PRINT_START) / PRINT_TIME);
      const glow = b <= 0 ? 0 : b < 1 ? Math.min(1, b * 8) * (1 - easeOut(Math.max(0, (b - 0.8) / 0.2))) : 0;
      setBuild(c, b > 0 ? m.baseH + easeInOut(b) * (m.totalH - m.baseH) : 0, glow);
      m.setPlate(1 - easeInOut(clamp01(b / 0.18)));
      m.setLineFade(easeInOut(clamp01((t - LIE_TIME * 0.35) / (LIE_TIME * 0.65 + PRINT_TIME * 0.5))));
      const k = easeInOut(clamp01((t - CENTER_START) / CENTER_TIME));
      if (k !== c.centerK) {
        setCenter(c, k);
        if (++c.shadowTick % 3 === 0) c.shadowDirty = true;
      }
      setContact(c, lie);
      if (t >= Math.max(LIE_TIME, PRINT_START + PRINT_TIME, CENTER_START + CENTER_TIME)) goLive(c, now);
    };

    const startFold = (c: Card, now: number) =>
      new Promise<void>((done) => {
        const m = c.model!;
        c.from = c.mode === "live" ? livePose(c) : currentPose(c);
        c.h0 = c.mode === "unfold" ? Math.max(0, c.hModel) : m.totalH;
        c.c0 = c.centerK;
        c.mode = "fold";
        c.t0 = now;
        c.hoverTarget = false;
        c.el.dataset.fold = "";
        m.setCutaway(true);
        c.onFolded = done;
        markBusy(now + FOLD_TOTAL + 50);
      });
    /** Поза посреди оживания — для нажатия, пока плита ещё ложится. */
    const currentPose = (c: Card): Pose => {
      const t = performance.now() - c.t0;
      const lie = easeInOut(clamp01(t / LIE_TIME));
      return mix({ ...topPose(c), az: c.topAz }, { ...livePose(c), az: spin }, lie);
    };

    const stepFold = (c: Card, now: number) => {
      const m = c.model!;
      const t = now - c.t0;
      const u = clamp01(t / FOLD_UNBUILD);
      const glow = u < 1 ? Math.min(1, u * 6) * (1 - easeOut(Math.max(0, (u - 0.75) / 0.25))) : 0;
      setBuild(c, (1 - easeInOut(u)) * c.h0, glow);
      if (c.centerK > 0) setCenter(c, c.c0 * (1 - easeInOut(clamp01((t - FOLD_RESCALE_START) / FOLD_RESCALE))));
      m.setPlate(easeInOut(clamp01((u - 0.5) / 0.4)));
      m.setLineFade(1 - easeInOut(clamp01(t / (FOLD_TOTAL * 0.7))));
      const k = easeInOut(clamp01((t - (FOLD_TOTAL - FOLD_CAMERA)) / FOLD_CAMERA));
      const to = topPose(c, c.from!.az);
      applyPose(c, mix(c.from!, to, k));
      m.setLabels(clamp01((k - 0.4) / 0.6));
      setContact(c, 1 - k);
      if (t >= FOLD_TOTAL) {
        applyPose(c, to);
        setBuild(c, 0, 0);
        m.setPlate(1);
        m.setLabels(1);
        m.setLineFade(0);
        setContact(c, 0);
        return true;
      }
      return false;
    };

    // ── Отрисовка: все карточки в один холст, каждая в свой квадрат ──
    const draw = () => {
      if (!mod) return;
      const t0 = performance.now();
      const { renderer } = mod.getRenderer();
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, hostW, hostH);
      renderer.autoClear = false;
      renderer.clear(true, true, true);
      // Карта теней — не больше одной за кадр (по кругу): пять макетов, «печатаемых» разом
      // после возврата со страницы проекта, иначе давали кадры по 35 мс
      let shadowBudget = 1;
      shadowTurn = (shadowTurn + 1) % Math.max(1, cards.length);
      for (let i = 0; i < cards.length; i++) {
        const c = cards[(i + shadowTurn) % cards.length];
        if (c.mode === "flat" || !c.model || !c.cam) continue;
        const y = hostH - c.vy - c.vs;
        renderer.setViewport(c.vx, y, c.vs, c.vs);
        renderer.setScissor(c.vx, y, c.vs, c.vs);
        renderer.setScissorTest(true);
        renderer.clearDepth();
        if (c.shadowDirty && shadowBudget > 0) {
          renderer.shadowMap.needsUpdate = true;
          c.shadowDirty = false;
          shadowBudget--;
        }
        const k = 1 + HOVER_LIGHT * c.hover - DIM_LIGHT * c.dim;
        for (const { light, base } of c.lights) light.intensity = base * k;
        renderer.render(c.model.scene, c.cam);
      }
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, hostW, hostH);
      renderer.autoClear = true;
      drawnFrame = renderer.info.render.frame;
      stats.frames++;
      stats.drawMs += performance.now() - t0;
    };

    const arrived = (c: Card) => {
      const st = stagger?.dataset.reveal;
      if (st === "pending") return false;
      if (st === "done" || reduced) return true;
      // Каскад: своя анимация появления карточки доиграла
      return c.el.getAnimations().length === 0;
    };

    // Медленные кадры подряд — снижаем плотность пикселей, быстрые — осторожно возвращаем
    const adaptDpr = (frameMs: number, now: number) => {
      if (frameMs > 200) return;
      avgFrame = avgFrame ? avgFrame * 0.92 + frameMs * 0.08 : frameMs;
      if (++slowCount < 45 || now - lastAdapt < 1500) return;
      slowCount = 0;
      const next =
        avgFrame > SLOW_FRAME ? Math.max(MIN_DPR_SCALE, dprScale * 0.8) : avgFrame < 18 ? Math.min(1, dprScale * 1.25) : dprScale;
      if (Math.abs(next - dprScale) < 0.01) return;
      dprScale = next;
      lastAdapt = now;
      layout();
    };

    // Цикл спит, когда ничего не движется: постоянный requestAnimationFrame отнимает у страницы
    // простой (lib/idle) — фоновая подготовка шла бы шагами по секунде. Будят его наведение,
    // готовый макет, смена размера; карточки, которые ждут конца каскада, проверяются по таймеру.
    const tick = (now: number) => {
      raf = 0;
      if (!mod || !visible) return;
      stats.busy = isBusy();
      const { renderer } = mod.getRenderer();
      // Холст мог нарисовать кто-то ещё (прогрев сцены при сборке) — свой кадр сразу
      const foreign = renderer.info.render.frame !== drawnFrame;
      if (now - lastNow < FRAME_MIN && !foreign) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const rawDt = lastNow ? now - lastNow : 16;
      const dt = Math.min(rawDt, 64);
      lastNow = now;
      let moving = false;
      // Общий угол — один раз за кадр для всех карточек
      if (!reduced && cards.some((c) => c.mode === "live" || c.mode === "unfold")) spin += dt * SPIN_SPEED;
      const anyHover = cards.some((c) => c.hoverTarget && (c.mode === "live" || c.mode === "unfold"));
      for (const c of cards) {
        if (c.mode === "flat") {
          // После возврата — по очереди, а не все пять разом
          if (c.model && !leaving && now >= holdUntil + (holdUntil ? c.index * RETURN_STEP : 0) && arrived(c)) startUnfold(c, now);
          else continue;
        }
        // Наведение: плавно (при reduced-motion — сразу)
        const ht = c.hoverTarget && c.mode !== "fold" ? 1 : 0;
        const dtg = anyHover && !c.hoverTarget ? 1 : 0;
        const ke = reduced ? 1 : 1 - Math.exp(-dt / HOVER_EASE);
        if (Math.abs(ht - c.hover) > 0.001 || Math.abs(dtg - c.dim) > 0.001) {
          const was = c.hover;
          c.hover += (ht - c.hover) * ke;
          c.dim += (dtg - c.dim) * ke;
          if (reduced) c.hover = 0; // без подъёма — только свет
          // Здание растёт/опускается — и его тень на плите вместе с ним (карта теней — раз в 3 кадра
          // и последний раз, когда наведение доехало: отставание тени на кадр-два не видно)
          if (c.hover !== was && c.model) {
            setCenter(c, c.centerK);
            if (++c.shadowTick % 3 === 0 || Math.abs(ht - c.hover) <= 0.001) c.shadowDirty = true;
          }
          moving = true;
        }
        if (c.mode === "unfold") {
          stepUnfold(c, now);
          moving = true;
        } else if (c.mode === "live") {
          c.az = spin;
          if (!reduced) moving = true;
          applyPose(c, livePose(c));
          setContact(c, 1);
        } else if (c.mode === "fold") {
          moving = true;
          if (stepFold(c, now)) {
            // Плоская картинка на месте 3D-плиты — дальше её снимет переход
            setFlat(c);
            const done = c.onFolded;
            c.onFolded = null;
            done?.();
          }
        }
      }
      if (moving || dirty || foreign) {
        if (moving && rawDt < 200) adaptDpr(rawDt, now);
        dirty = false;
        draw();
        // Карта теней — одна за кадр. Когда ожили сразу все (макеты собрались до прихода на экран, а
        // вращения нет — «меньше движения»), остальным нужен ещё кадр: иначе цикл засыпал, и тень
        // оставалась от здания в полный размер
        if (cards.some((c) => c.mode !== "flat" && c.shadowDirty)) dirty = true;
      }
      // Холст виден, когда ожил хоть один макет: до того на нём могли бы мелькнуть кадры прогрева,
      // которые сборка сцены рисует на общем холсте (filter, а не opacity: такой слой браузер
      // всё же рисует — шейдеры компоновки холста готовы к первому появлению)
      const anyShown = cards.some((c) => c.mode !== "flat");
      const hide = anyShown ? "" : "opacity(0)";
      if (host.style.filter !== hide) host.style.filter = hide;
      // Пока часть макетов ещё собирается, рисуем каждый кадр — прогревочные кадры сборки не попадут на экран
      if (moving || dirty || (anyShown && cards.some((c) => !c.model))) raf ||= requestAnimationFrame(tick);
      else if (cards.some((c) => c.mode === "flat" && c.model)) waitTimer = window.setTimeout(wake, 120);
    };

    let waitTimer = 0;
    const wake = () => {
      if (!visible || !mod || disposed) return;
      clearTimeout(waitTimer);
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const startLoop = () => {
      lastNow = 0;
      dirty = true;
      wake();
    };
    const stopLoop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(waitTimer);
    };

    // ── Загрузка: по одной сцене, срочно — когда раздел на экране ──
    let onShown = () => {};
    const shown = new Promise<void>((r) => (onShown = r));
    // Движок 3D: исполнение модуля three.js (~100 мс на медленном процессоре) и создание холста
    // WebGL (~70 мс) — двумя отдельными шагами и только в паузе. Раньше ожидание паузы отменялось,
    // как только раздел показывался, и оба шага попадали в прокрутку «резюме → проекты» (кадр 230 мс).
    // Начинаем сразу после интро: на обложке в это время ничего не движется на главном потоке.
    // Раздел уже на экране — ждём только конца прокрутки и каскада: курсор может двигаться
    const gap = () => Promise.race([idlePause({ quiet: true, calm: true }), shown.then(() => idlePause({ calm: true }))]);
    let booting: Promise<typeof import("./modelScene") | null> | null = null;
    const boot = () =>
      (booting ??= (async () => {
        if (sceneModule) return sceneModule;
        await new Promise((r) => setTimeout(r, Math.max(0, INTRO_DONE - performance.now())));
        await gap();
        if (disposed) return null;
        const loaded = await import("./modelScene");
        await gap();
        if (disposed) return null;
        loaded.getRenderer();
        return (sceneModule = loaded);
      })());

    let loading = false;
    let current: Card | null = null;
    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        stats.stage = "boot";
        const loaded = await boot();
        if (!loaded || disposed || !wide.matches) return;
        // Файлы макетов качаются, пока собирается первый, — по порядку карточек
        void loaded.prefetchModels(cards.map((c) => c.src));
        // Прогрев видеокарты (GpuWarmup) — первым, но раздел на экране его не ждёт
        stats.stage = "gpu-warm";
        if (!visible) await Promise.race([whenGpuWarm(), shown]);
        if (disposed || !wide.matches) return;
        // Возврат со страницы проекта: холст и макеты ставим, когда доиграл перелёт иконки
        // (ViewTransitionScroll держит markBusy) — смена буфера холста и подготовка пяти карточек
        // давали задачу ~150 мс посреди перехода. Карточки и так оживают только через RETURN_HOLD.
        // mod — только после ожидания: по нему и layout() (ResizeObserver) меняет буфер холста
        if (holdUntil && !mod) {
          stats.stage = "return";
          await idlePause({ calm: true });
          if (disposed || !wide.matches) return;
        }
        mod ??= loaded;
        const { canvas } = mod.getRenderer();
        canvas.className = styles.orbitCanvas;
        host.appendChild(canvas);
        mod.setRedraw(() => draw());
        layout();
        startLoop();
        // Готовые сцены (возврат на главную) приходят сразу, и без пауз холст и все пять карточек
        // ставились одной задачей — до ~140 мс через 1,2 с после «Назад». Между карточками
        // отдаём управление браузеру (новая задача, кадр успевает пройти).
        const yieldTask = () => new Promise<void>((r) => setTimeout(r, 0));
        await yieldTask();
        for (const c of cards) {
          if (disposed) return;
          if (c.model) continue;
          current = c;
          stats.stage = "model " + c.src.slug;
          c.requested = performance.now();
          const m = await mod.prepareModel(c.src, { urgent: visible });
          if (disposed) return;
          attach(c, m);
          dirty = true;
          wake();
          await yieldTask();
        }
        current = null;
        stats.stage = "done";
      } catch (err) {
        // Без WebGL или при ошибке — плоские карточки
        console.warn("ProjectOrbit:", err);
        teardown();
      } finally {
        loading = false;
      }
    };

    const teardown = () => {
      stopLoop();
      for (const c of cards) {
        setFlat(c);
        delete c.el.dataset.fold;
        detach(c);
        c.fit = null;
      }
      if (mod) {
        const { canvas, renderer } = mod.getRenderer();
        renderer.setScissorTest(false);
        renderer.autoClear = true;
        if (canvas.parentElement === host) canvas.remove();
        mod.setRedraw(null);
      }
    };

    // ── Видимость: рядом — загружаем, на экране — рисуем ──
    const nearIo = new IntersectionObserver(
      ([e]) => {
        near = e.isIntersecting;
        if (near && wide.matches) void load();
      },
      { rootMargin: "100% 0px" },
    );
    const visIo = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) onShown();
      if (!wide.matches) return;
      if (visible) {
        // Раздел на экране — сборку, что идёт сейчас, ускоряем
        if (current && mod) void mod.prepareModel(current.src, { urgent: true }).catch(() => {});
        void load();
        startLoop();
      } else stopLoop();
    });
    nearIo.observe(grid);
    visIo.observe(grid);
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (wide.matches && !saveData) boot().catch(() => (booting = null));

    const onWide = () => {
      if (wide.matches) {
        if (near) void load();
        startLoop();
      } else teardown();
    };
    wide.addEventListener("change", onWide);

    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        layout();
        wake();
      });
    });
    ro.observe(grid);

    // ── Наведение и нажатие ──
    const cardOf = (t: EventTarget | null) => {
      const a = (t as Element | null)?.closest?.("a");
      return cards.find((c) => c.el === a);
    };
    const onEnter = (e: PointerEvent) => {
      const c = cardOf(e.target);
      if (c) c.hoverTarget = true;
      wake();
    };
    const onLeave = (e: PointerEvent) => {
      const c = cardOf(e.target);
      if (c && !c.el.matches(":focus-visible")) c.hoverTarget = false;
      wake();
    };
    const onFocus = (e: FocusEvent) => {
      const c = cardOf(e.target);
      if (c && c.el.matches(":focus-visible")) c.hoverTarget = true;
      wake();
    };
    const onBlur = (e: FocusEvent) => {
      const c = cardOf(e.target);
      if (c && !c.el.matches(":hover")) c.hoverTarget = false;
      wake();
    };
    for (const c of cards) {
      c.el.addEventListener("pointerenter", onEnter);
      c.el.addEventListener("pointerleave", onLeave);
      c.el.addEventListener("focus", onFocus);
      c.el.addEventListener("blur", onBlur);
    }

    let leaveTimer = 0;
    const onClick = (e: MouseEvent) => {
      const c = cardOf(e.target);
      if (!c || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      // Плоская карточка — обычный переход
      if (c.mode === "flat" || !c.model) return;
      e.preventDefault();
      e.stopPropagation();
      if (leaving) return;
      leaving = true;
      const href = c.el.getAttribute("href") ?? "/";
      const go = async () => {
        if (!reduced) {
          dirty = true;
          startLoop();
          await startFold(c, performance.now());
        } else {
          setFlat(c);
        }
        markArrival("proj-open");
        // Кадр на отрисовку плоской картинки — её снимет переход
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        router.push(href, { transitionTypes: ["proj-open"] });
        // Переход не состоялся (ошибка сети) — карточка снова оживает
        leaveTimer = window.setTimeout(() => {
          leaving = false;
          delete c.el.dataset.fold;
        }, 4000);
      };
      void go();
    };
    grid.addEventListener("click", onClick, true);

    return () => {
      disposed = true;
      clearTimeout(leaveTimer);
      cancelAnimationFrame(resizeRaf);
      nearIo.disconnect();
      visIo.disconnect();
      ro.disconnect();
      wide.removeEventListener("change", onWide);
      grid.removeEventListener("click", onClick, true);
      for (const c of cards) {
        c.el.removeEventListener("pointerenter", onEnter);
        c.el.removeEventListener("pointerleave", onLeave);
        c.el.removeEventListener("focus", onFocus);
        c.el.removeEventListener("blur", onBlur);
      }
      teardown();
      contactTex?.dispose();
      contactGeo?.dispose();
    };
  }, [key, router]);

  return <div ref={hostRef} className={styles.orbit} aria-hidden="true" />;
}
