// ==UserScript==
// @name         AWA Toolkit
// @namespace    https://github.com/UpDownLeftDie/AWA-Toolkit
// @version      2.9.8
// @author       jaredcat
// @description  Artifact Optimizer, Control Center tasks, giveaway/vault filters, and UCF reading mode
// @license      AGPL-3.0-or-later
// @icon         https://raw.githubusercontent.com/UpDownLeftDie/AWA-Toolkit/main/icon.png
// @icon64       https://raw.githubusercontent.com/UpDownLeftDie/AWA-Toolkit/main/icon64.png
// @homepageURL  https://github.com/UpDownLeftDie/AWA-Toolkit
// @supportURL   https://github.com/UpDownLeftDie/AWA-Toolkit/issues
// @downloadURL  https://raw.githubusercontent.com/UpDownLeftDie/AWA-Toolkit/main/dist/awa-toolkit.user.js
// @updateURL    https://raw.githubusercontent.com/UpDownLeftDie/AWA-Toolkit/main/dist/awa-toolkit.user.js
// @match        *://*.alienwarearena.com/*
// @connect      store.steampowered.com
// @connect      raw.githubusercontent.com
// @connect      api.twitch.tv
// @connect      id.twitch.tv
// @grant        GM.getValue
// @grant        GM.notification
// @grant        GM.openInTab
// @grant        GM.setValue
// @grant        GM_info
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @grant        window.focus
// @run-at       document-start
// ==/UserScript==

(async function() {
	"use strict";
	var __defProp = Object.defineProperty;
	var __esmMin = (fn, res, err) => () => {
		if (err) throw err[0];
		try {
			return fn && (res = fn(fn = 0)), res;
		} catch (e) {
			throw err = [e], e;
		}
	};
	var __exportAll = (all, flags) => {
		let target = Object.setPrototypeOf({}, null);
		for (var name in all) __defProp(target, name, {
			get: all[name],
			enumerable: true
		});
		if (!(flags & 1)) __defProp(target, Symbol.toStringTag, { value: "Module" });
		return flags & 2 ? target : Object.preventExtensions(target);
	};
	var _GM, _GM_xmlhttpRequest, _unsafeWindow;
	var init_client_D04v0D9J = __esmMin((() => {
		_GM = (() => typeof GM != "undefined" ? GM : void 0)();
		_GM_xmlhttpRequest = (() => typeof GM_xmlhttpRequest != "undefined" ? GM_xmlhttpRequest : void 0)();
		_unsafeWindow = (() => typeof unsafeWindow != "undefined" ? unsafeWindow : void 0)();
	}));
	var settingsPopup_DRD9jZMb_exports = __exportAll({ openTwitchSettingsPopup: () => openTwitchSettingsPopup });
	function closeTwitchSettingsPopup() {
		if (popupState.keyListener) {
			document.removeEventListener("keydown", popupState.keyListener, { capture: true });
			delete popupState.keyListener;
		}
		document.querySelector(`#${TWITCH_SETTINGS_ID}`)?.remove();
	}
	async function openTwitchSettingsPopup() {
		ensureOptimizerStyles();
		closeTwitchSettingsPopup();
		const settings = await getArtifactSettings();
		const root = document.createElement("div");
		root.id = TWITCH_SETTINGS_ID;
		root.setAttribute("role", "dialog");
		root.setAttribute("aria-modal", "true");
		root.setAttribute("aria-label", "Twitch settings");
		root.innerHTML = `
    <div class="ao-dialog-scrim" data-ao-twitch-settings="cancel"></div>
    <div class="ao-dialog">
      <div class="ao-dialog-title">Twitch settings</div>
      <div class="ao-muted">Open stream picker options and Twitch login for follows / titles.</div>
      ${renderTwitchSettingsFieldsHtml(settings)}
      <div class="ao-dialog-actions">
        <button type="button" class="ao-secondary" data-ao-twitch-settings="cancel">Cancel</button>
        <button type="button" data-ao-twitch-settings="save">Save</button>
      </div>
    </div>
  `;
		const onKeydown = (event) => {
			if (event.key !== "Escape") return;
			event.preventDefault();
			event.stopImmediatePropagation();
			closeTwitchSettingsPopup();
		};
		popupState.keyListener = onKeydown;
		document.addEventListener("keydown", onKeydown, { capture: true });
		root.addEventListener("click", (event) => {
			const target = event.target;
			if (!(target instanceof Element)) return;
			const action = target.closest("[data-ao-twitch-settings]");
			if (!action || !root.contains(action)) return;
			const kind = action.dataset.aoTwitchSettings;
			if (kind === "cancel") {
				closeTwitchSettingsPopup();
				return;
			}
			if (kind !== "save") return;
			(async () => {
				if (!await didPersistTwitchFormSettings(root)) return;
				closeTwitchSettingsPopup();
				showAoToast("Twitch settings saved.");
			})();
		});
		document.body.append(root);
		bindTwitchAuthControls(root);
		bindTwitchPickRuleControls(root);
		root.querySelector("#ao-twitch-connect")?.focus();
	}
	var popupState;
	var init_settingsPopup_DRD9jZMb = __esmMin((() => {
		init_panels_D96hZtRD();
		popupState = {};
	}));
	function traceHost() {
		try {
			return _unsafeWindow;
		} catch {}
		return globalThis;
	}
	function isActionTraceFlagOn() {
		return Reflect.get(traceHost(), FLAG_KEY) === true;
	}
	function syncSandboxPlanTrace(isEnabled) {
		Reflect.set(globalThis, "__AWA_PLAN_TRACE__", isEnabled);
		Reflect.set(globalThis, FLAG_KEY, isEnabled);
	}
	function installDebugActionTraceConsole() {
		const host = traceHost();
		Reflect.set(host, "__AWA_DUMP_ACTION_TRACE__", dumpDebugActionTrace);
		Reflect.set(host, "__AWA_ACTION_TRACE_LINES__", lines);
		Reflect.set(host, "__AWA_CLEAR_ACTION_TRACE__", clearDebugActionTrace);
		if (!isActionTraceFlagOn()) return;
		Reflect.set(host, "__AWA_PLAN_TRACE__", true);
		syncSandboxPlanTrace(true);
	}
	function formatDetail(detail) {
		try {
			return JSON.stringify(detail);
		} catch {
			if (detail instanceof Error) return JSON.stringify({
				name: detail.name,
				message: detail.message
			});
			return `[unserializable ${typeof detail}]`;
		}
	}
	function debugActionTrace(message, detail) {
		if (!isActionTraceFlagOn()) return;
		syncSandboxPlanTrace(true);
		const stamp = new Date().toISOString();
		const line = detail === void 0 ? `${PREFIX} ${stamp} ${message}` : `${PREFIX} ${stamp} ${message} ${formatDetail(detail)}`;
		lines.push(line);
		if (lines.length > MAX_LINES) lines.splice(0, lines.length - MAX_LINES);
		if (detail === void 0) console.info(`${PREFIX} ${message}`);
		else console.info(`${PREFIX} ${message}`, detail);
	}
	function dumpDebugActionTrace() {
		return lines.join("\n");
	}
	function clearDebugActionTrace() {
		lines.length = 0;
	}
	var PREFIX, MAX_LINES, FLAG_KEY, lines;
	var init_debugTrace_3_NrRQK2 = __esmMin((() => {
		init_client_D04v0D9J();
		PREFIX = "[AWA Toolkit][trace]";
		MAX_LINES = 250;
		FLAG_KEY = "__AWA_ACTION_TRACE__";
		lines = [];
	}));
	var autoEquip_B1hCYALD_exports = __exportAll({
		onSwapScheduleDueForAutoEquip: () => onSwapScheduleDueForAutoEquip,
		scheduleAutoEquip: () => scheduleAutoEquip
	});
	function isEquipReadyNow(todo) {
		return todo.equipCombo !== void 0 && (todo.urgency?.readyAtMs ?? 0) <= 0;
	}
	function readyEquipTodo(todos) {
		const ready = todos.filter((todo) => isEquipReadyNow(todo));
		const allArp = ready.find((todo) => todo.equipCombo === "allArp");
		if (allArp) return allArp;
		return ready.find((todo) => todo.equipCombo === "best");
	}
	function equipFingerprint(comboKey, result) {
		return `${comboKey}:${(comboForKey(comboKey, result)?.artifacts ?? []).map((artifact) => artifact.instanceId).toSorted((left, right) => left - right).join(",")}`;
	}
	function comboForKey(key, result) {
		return key === "allArp" ? result.allArpLoadout : result.best;
	}
	function labelForKey(key) {
		return key === "allArp" ? "All-ARP%" : "recommended";
	}
	function isGatheredData(source) {
		return "snapshot" in source;
	}
	function abortAutoEquip(reason, detail) {
		console.warn(`[AWA Toolkit] Auto-equip skipped — ${reason}`);
		debugActionTrace(`auto-equip abort: ${reason}`, detail);
	}
	function summarizeTodos(todos) {
		return todos.slice(0, 8).map((todo, index) => ({
			rank: index + 1,
			text: todo.text,
			equipCombo: todo.equipCombo,
			readyAtMs: todo.urgency?.readyAtMs,
			kind: todo.kind
		}));
	}
	function summarizeCombo(combo) {
		if (!combo) return;
		return {
			allArpPct: combo.allArpPct,
			names: combo.artifacts.map((artifact) => artifact.displayName),
			instanceIds: comboInstanceIds(combo)
		};
	}
	function comboInstanceIds(combo) {
		return combo.artifacts.map((artifact) => artifact.instanceId).toSorted((left, right) => left - right);
	}
	function isGatherReadyForAutoEquip(data) {
		const snapshot = data.snapshot;
		if (!snapshot || snapshot.artifacts.length === 0) return false;
		if (requiresRemoteSnapshotHydrate(snapshot)) return false;
		if (hasElapsedShowroomLock(data.settings, snapshot.slotLocks)) return false;
		return true;
	}
	function isAutoEquipComboSafe(comboKey, combo, snapshot, current, result) {
		if (!combo || combo.artifacts.length === 0) return false;
		if (!snapshot || snapshot.artifacts.length === 0) return false;
		if (comboKey === "allArp" && combo.allArpPct <= 0) return false;
		const expected = result ? comboForKey(comboKey, result) : combo;
		if (expected && comboInstanceIds(combo).join(",") !== comboInstanceIds(expected).join(",")) return false;
		if (isSameLoadout(combo.artifacts, current?.artifacts)) return false;
		const ownedIds = new Set(snapshot.artifacts.map((artifact) => artifact.instanceId));
		return combo.artifacts.every((artifact) => ownedIds.has(artifact.instanceId));
	}
	function resolveReadyEquip(data) {
		const { todos } = buildActionPlanDetailed(data.result, data.settings, data.siteState, data.nowMs);
		const ready = readyEquipTodo(todos);
		const comboKey = ready?.equipCombo;
		debugActionTrace("auto-equip resolve plan", {
			topTodos: summarizeTodos(todos),
			readyText: ready?.text,
			readyEquipCombo: comboKey,
			current: summarizeCombo(data.result.current),
			best: summarizeCombo(data.result.best),
			allArp: summarizeCombo(data.result.allArpLoadout)
		});
		if (!comboKey) return;
		const combo = comboForKey(comboKey, data.result);
		if (!combo || !isAutoEquipComboSafe(comboKey, combo, data.snapshot, data.result.current, data.result)) {
			debugActionTrace("auto-equip resolve rejected unsafe combo", {
				comboKey,
				combo: summarizeCombo(combo)
			});
			return;
		}
		return {
			comboKey,
			combo
		};
	}
	async function applyReadyEquip(comboKey, generation) {
		if (runtime.isApplying || runtime.generation !== generation) return;
		runtime.isApplying = true;
		try {
			debugActionTrace("auto-equip pre-apply remote refresh", {
				generation,
				intendedComboKey: comboKey
			});
			const fresh = await gatherData({
				remote: true,
				scheduleAutoEquip: false
			});
			if (runtime.generation !== generation) {
				abortAutoEquip("newer gather superseded pre-apply refresh", {
					generation,
					runtimeGeneration: runtime.generation
				});
				return;
			}
			if (!isAutoEquipEnabled(fresh.settings)) {
				abortAutoEquip("auto-equip disabled during refresh");
				return;
			}
			if (!isGatherReadyForAutoEquip(fresh)) {
				abortAutoEquip("Showroom state not settled after refresh");
				return;
			}
			const resolved = resolveReadyEquip(fresh);
			if (resolved?.comboKey !== comboKey) {
				abortAutoEquip("plan no longer wants this equip after refresh", {
					intendedComboKey: comboKey,
					resolvedComboKey: resolved?.comboKey,
					resolved: summarizeCombo(resolved?.combo)
				});
				return;
			}
			const fingerprint = equipFingerprint(comboKey, fresh.result);
			if (runtime.failedFingerprint === fingerprint) {
				abortAutoEquip("same loadout already failed this session", { fingerprint });
				return;
			}
			const applyDetail = {
				comboKey,
				instanceIds: comboInstanceIds(resolved.combo),
				allArpPct: resolved.combo.allArpPct,
				names: resolved.combo.artifacts.map((artifact) => artifact.displayName)
			};
			console.info("[AWA Toolkit] Auto-equip applying", applyDetail);
			debugActionTrace("auto-equip applying", applyDetail);
			showAoToast(`Auto-equipping ${labelForKey(comboKey)}…`);
			const didApply = await didConfirmAndApplyCombo(resolved.combo, fresh.result.current, fresh.settings, labelForKey(comboKey), {
				result: fresh.result,
				skipConfirm: true
			});
			if (runtime.generation !== generation) return;
			debugActionTrace("auto-equip apply finished", {
				didApply,
				fingerprint
			});
			if (didApply) delete runtime.failedFingerprint;
			else runtime.failedFingerprint = fingerprint;
		} catch (error) {
			console.warn("[AWA Toolkit] Auto-equip failed", error);
			abortAutoEquip("unexpected error", { error: error instanceof Error ? error.message : String(error) });
		} finally {
			runtime.isApplying = false;
		}
	}
	function runSettledAutoEquip(generation) {
		if (runtime.generation !== generation || runtime.isApplying) return;
		const data = gatheredCache.current;
		if (!data || !isAutoEquipEnabled(data.settings)) {
			debugActionTrace("auto-equip settle skipped", {
				generation,
				hasData: Boolean(data),
				enabled: Boolean(data && isAutoEquipEnabled(data.settings))
			});
			return;
		}
		if (!isGatherReadyForAutoEquip(data)) {
			abortAutoEquip("cache not settled at fire time");
			return;
		}
		const resolved = resolveReadyEquip(data);
		if (!resolved || runtime.generation !== generation) {
			debugActionTrace("auto-equip settle: nothing ready", {
				generation,
				runtimeGeneration: runtime.generation
			});
			return;
		}
		debugActionTrace("auto-equip settle: applying ready equip", {
			generation,
			comboKey: resolved.comboKey,
			combo: summarizeCombo(resolved.combo)
		});
		applyReadyEquip(resolved.comboKey, generation);
	}
	function scheduleAutoEquip(source) {
		if (runtime.isApplying) {
			debugActionTrace("auto-equip schedule ignored: applying");
			return;
		}
		runtime.generation += 1;
		const generation = runtime.generation;
		if (runtime.settleTimer !== void 0) {
			clearTimeout(runtime.settleTimer);
			delete runtime.settleTimer;
		}
		if (!isAutoEquipEnabled(source.settings)) {
			delete runtime.failedFingerprint;
			debugActionTrace("auto-equip schedule skipped: disabled");
			return;
		}
		if (!isGatheredData(source) || !isGatherReadyForAutoEquip(source)) {
			debugActionTrace("auto-equip schedule skipped: not ready", {
				isGathered: isGatheredData(source),
				gatherReady: isGatheredData(source) && isGatherReadyForAutoEquip(source),
				scrapedAt: isGatheredData(source) ? source.snapshot?.scrapedAt : void 0
			});
			return;
		}
		debugActionTrace("auto-equip armed (settle wait)", {
			generation,
			settleMs: AUTO_EQUIP_SETTLE_MS,
			nowMs: source.nowMs,
			current: summarizeCombo(source.result.current),
			best: summarizeCombo(source.result.best),
			allArp: summarizeCombo(source.result.allArpLoadout)
		});
		runtime.settleTimer = setTimeout(() => {
			delete runtime.settleTimer;
			runSettledAutoEquip(generation);
		}, AUTO_EQUIP_SETTLE_MS);
	}
	async function onSwapScheduleDueForAutoEquip() {
		try {
			scheduleAutoEquip(await gatherData({ remote: true }));
		} catch (error) {
			console.warn("[AWA Toolkit] Auto-equip after swap schedule failed", error);
		}
	}
	var AUTO_EQUIP_SETTLE_MS, runtime;
	var init_autoEquip_B1hCYALD = __esmMin((() => {
		init_debugTrace_3_NrRQK2();
		init_panels_D96hZtRD();
		AUTO_EQUIP_SETTLE_MS = 1e3;
		runtime = {
			isApplying: false,
			generation: 0
		};
	}));
	var debugTrace_BkCxnYrb_exports = __exportAll({
		debugActionTrace: () => debugActionTrace,
		installDebugActionTraceConsole: () => installDebugActionTraceConsole
	});
	var init_debugTrace_BkCxnYrb = __esmMin((() => {
		init_debugTrace_3_NrRQK2();
	}));
	function isPartialSettings$1(value) {
		return typeof value === "object" && !!value;
	}
	function mergeActivities(base, incoming) {
		if (!incoming) return base;
		const legacy = incoming;
		const next = { ...base };
		if (legacy.communityEvent && !legacy.dailyQuests) next.dailyQuests = {
			enabled: legacy.communityEvent.enabled,
			frequency: typeof legacy.communityEvent.frequency === "number" ? legacy.communityEvent.frequency : 1
		};
		for (const key of Object.keys(DEFAULT_ACTIVITIES)) {
			const value = incoming[key];
			if (!value) continue;
			next[key] = {
				enabled: value.enabled,
				frequency: typeof value.frequency === "number" ? value.frequency : 1
			};
		}
		return next;
	}
	function parseStoredTwitchLogins(value) {
		if (!Array.isArray(value)) return;
		return parsePreferredTwitchStreamers(value.filter((item) => typeof item === "string").join("\n"));
	}
	function applyTwitchStreamerLists(settings, parsed) {
		const preferredLogins = parseStoredTwitchLogins(parsed.preferredTwitchStreamers);
		if (preferredLogins) settings.preferredTwitchStreamers = preferredLogins;
		const blockedLogins = parseStoredTwitchLogins(parsed.blockedTwitchStreamers);
		if (blockedLogins) settings.blockedTwitchStreamers = blockedLogins;
		if (typeof parsed.twitchTitlePreferPattern === "string") settings.twitchTitlePreferPattern = normalizeTwitchTitlePreferPattern(parsed.twitchTitlePreferPattern);
		if (parsed.twitchPickRuleOrder !== void 0) settings.twitchPickRuleOrder = normalizeTwitchPickRuleOrder(parsed.twitchPickRuleOrder);
	}
	function applyVaultDiscountDismissedCycle(settings, value) {
		if (typeof value !== "string") return;
		if (value) settings.vaultDiscountDismissedCycle = value;
		else delete settings.vaultDiscountDismissedCycle;
	}
	function applyParsedSettings(settings, parsed) {
		settings.activities = mergeActivities(settings.activities, parsed.activities);
		if (typeof parsed.pendingVaultPurchaseArp === "number") settings.pendingVaultPurchaseArp = parsed.pendingVaultPurchaseArp;
		if (typeof parsed.manualFragments === "number") settings.manualFragments = parsed.manualFragments;
		if (Array.isArray(parsed.manualArtifacts)) settings.manualArtifacts = parsed.manualArtifacts;
		if (typeof parsed.preferScraped === "boolean") settings.preferScraped = parsed.preferScraped;
		if (Array.isArray(parsed.slotCooldowns)) settings.slotCooldowns = parsed.slotCooldowns;
		applyVaultDiscountDismissedCycle(settings, parsed.vaultDiscountDismissedCycle);
		if (typeof parsed.marketplaceDiscountPriorityPending === "boolean") settings.marketplaceDiscountPriorityPending = parsed.marketplaceDiscountPriorityPending;
		applyTwitchStreamerLists(settings, parsed);
		if (typeof parsed.utcDailyEndBufferHours === "number") settings.utcDailyEndBufferHours = clampUtcDailyEndBufferHours(parsed.utcDailyEndBufferHours);
		if (typeof parsed.browserNotifications === "boolean") settings.browserNotifications = parsed.browserNotifications;
		if (typeof parsed.allowAccountActions === "boolean") settings.allowAccountActions = parsed.allowAccountActions;
		if (typeof parsed.autoEquipArtifacts === "boolean") settings.autoEquipArtifacts = parsed.autoEquipArtifacts;
		if (typeof parsed.achievementsEnabled === "boolean") settings.achievementsEnabled = parsed.achievementsEnabled;
		settings.notificationTypes = mergeNotificationTypes(settings.notificationTypes, parsed.notificationTypes);
	}
	function mergeNotificationTypes(base, incoming) {
		if (!incoming) return base;
		const next = { ...base };
		for (const key of NOTIFICATION_TYPE_KEYS) if (typeof incoming[key] === "boolean") next[key] = incoming[key];
		return next;
	}
	function twitchLoginFromInput(value) {
		let text = value.trim();
		if (!text) return "";
		text = text.replace(/^https?:\/\//i, "");
		text = text.replace(/^(www\.)?twitch\.tv\//i, "");
		text = text.replace(/^@/, "");
		return (text.split(/[/?#]/, 1)[0] ?? "").trim().toLowerCase();
	}
	function parsePreferredTwitchStreamers(raw) {
		const logins = [];
		const seen = new Set();
		for (const token of raw.split(/[\n,]+/)) {
			const login = twitchLoginFromInput(token);
			if (!login || seen.has(login)) continue;
			seen.add(login);
			logins.push(login);
		}
		return logins;
	}
	function normalizeTwitchTitlePreferPattern(raw) {
		return raw.trim();
	}
	function compileTwitchTitlePreferRegex(pattern) {
		const source = normalizeTwitchTitlePreferPattern(pattern);
		if (!source) return;
		try {
			return new RegExp(source, "i");
		} catch {
			return;
		}
	}
	function isTwitchPickRule(value) {
		return typeof value === "string" && TWITCH_PICK_RULES.includes(value);
	}
	function normalizeTwitchPickRuleOrder(value) {
		const ordered = [];
		const seen = new Set();
		if (Array.isArray(value)) for (const item of value) {
			if (!isTwitchPickRule(item) || seen.has(item)) continue;
			seen.add(item);
			ordered.push(item);
		}
		for (const rule of DEFAULT_TWITCH_PICK_RULE_ORDER) {
			if (seen.has(rule)) continue;
			seen.add(rule);
			if (rule === "preferred") {
				ordered.unshift(rule);
				continue;
			}
			ordered.push(rule);
		}
		return ordered;
	}
	function clampUtcDailyEndBufferHours(hours) {
		return Number.isFinite(hours) ? Math.min(12, Math.max(0, hours)) : 1;
	}
	function utcDailyEndBufferMs(settings) {
		return clampUtcDailyEndBufferHours(settings.utcDailyEndBufferHours) * MS_PER_HOUR$1;
	}
	async function getArtifactSettings() {
		const raw = await _GM.getValue(SETTINGS_KEY$1);
		const settings = {
			...defaultArtifactSettings,
			activities: { ...DEFAULT_ACTIVITIES },
			manualArtifacts: [],
			slotCooldowns: [],
			preferredTwitchStreamers: [],
			blockedTwitchStreamers: [],
			twitchTitlePreferPattern: DEFAULT_TWITCH_TITLE_PREFER_PATTERN,
			twitchPickRuleOrder: [...DEFAULT_TWITCH_PICK_RULE_ORDER],
			notificationTypes: { ...DEFAULT_NOTIFICATION_TYPES }
		};
		if (!raw) return settings;
		try {
			const parsedUnknown = typeof raw === "string" ? JSON.parse(raw) : raw;
			if (!isPartialSettings$1(parsedUnknown)) return settings;
			applyParsedSettings(settings, parsedUnknown);
		} catch (error) {
			console.error("[Artifact Optimizer] Error parsing settings:", error);
		}
		return settings;
	}
	async function saveArtifactSettings(patch) {
		const previous = await getArtifactSettings();
		const next = {
			...previous,
			...patch,
			activities: patch.activities ? {
				...previous.activities,
				...patch.activities
			} : previous.activities,
			notificationTypes: patch.notificationTypes ? {
				...previous.notificationTypes,
				...patch.notificationTypes
			} : previous.notificationTypes,
			utcDailyEndBufferHours: clampUtcDailyEndBufferHours(patch.utcDailyEndBufferHours ?? previous.utcDailyEndBufferHours)
		};
		await _GM.setValue(SETTINGS_KEY$1, JSON.stringify(next));
		return next;
	}
	function findCooldownEntry(settings, position) {
		return settings.slotCooldowns.find((entry) => entry.position === position);
	}
	function isShowroomSlotLocked(position, options = {}) {
		return options.equippedSlotLocked ?? options.slotLocks?.[position] === true;
	}
	function showroomCooldownRemainingMs(settings, position, options = {}) {
		return isShowroomSlotLocked(position, options) ? cooldownRemainingMs(settings, position, options.now) : 0;
	}
	function cooldownRemainingMs(settings, position, now = Date.now()) {
		const entry = findCooldownEntry(settings, position);
		if (!entry) return 0;
		const changedAt = Date.parse(entry.changedAt);
		return Number.isNaN(changedAt) ? 0 : Math.max(0, COOLDOWN_MS - (now - changedAt));
	}
	function hasElapsedShowroomLock(settings, slotLocks, now = Date.now()) {
		if (!slotLocks) return false;
		return [
			1,
			2,
			3
		].some((position) => {
			return slotLocks[position] === true && findCooldownEntry(settings, position) !== void 0 && cooldownRemainingMs(settings, position, now) <= 0;
		});
	}
	function areAllLockedSlotsElapsed(settings, slotLocks, now = Date.now()) {
		if (!slotLocks) return false;
		const locked = [
			1,
			2,
			3
		].filter((position) => slotLocks[position] === true);
		if (locked.length === 0) return false;
		return locked.every((position) => {
			return findCooldownEntry(settings, position) !== void 0 && cooldownRemainingMs(settings, position, now) <= 0;
		});
	}
	async function recordSlotChange(position, artifactInstanceId) {
		const rest = (await getArtifactSettings()).slotCooldowns.filter((entry) => entry.position !== position);
		const entry = {
			position,
			changedAt: new Date().toISOString()
		};
		if (artifactInstanceId !== void 0) entry.artifactInstanceId = artifactInstanceId;
		rest.push(entry);
		await saveArtifactSettings({ slotCooldowns: rest });
	}
	function isCompleteSlotLockMap(slotLocks) {
		return SLOT_POSITIONS$1.every((position) => typeof slotLocks[position] === "boolean");
	}
	async function syncSlotLocksFromScrape(slotLocks, now = Date.now()) {
		const previous = (await getArtifactSettings()).slotCooldowns;
		const next = [];
		for (const position of SLOT_POSITIONS$1) {
			if (slotLocks[position] !== true) continue;
			const existing = previous.find((entry) => entry.position === position);
			if (existing) {
				next.push(existing);
				continue;
			}
			next.push({
				position,
				changedAt: new Date(now).toISOString(),
				estimated: true
			});
		}
		if (!isCompleteSlotLockMap(slotLocks)) {
			for (const entry of previous) if (slotLocks[entry.position] !== false && next.every((row) => row.position === entry.position)) next.push(entry);
		}
		if (JSON.stringify(previous) !== JSON.stringify(next)) await saveArtifactSettings({ slotCooldowns: next });
	}
	function isNotificationTypeEnabled(settings, key) {
		return settings.notificationTypes[key];
	}
	function areAccountActionsEnabled(settings) {
		return settings.allowAccountActions;
	}
	function isAutoEquipEnabled(settings) {
		return settings.allowAccountActions && settings.autoEquipArtifacts;
	}
	function areAchievementsEnabled(settings) {
		return settings.achievementsEnabled;
	}
	function artifactTierAt(index) {
		return ARTIFACT_TIERS[index];
	}
	function upgradeFocusOrder(ownedFamilyIds) {
		if (ownedFamilyIds.has("herkow-plasma-chamber")) return END_GAME_HPC_UPGRADE_ORDER;
		return ownedFamilyIds.has("pn295") ? END_GAME_NO_HPC_UPGRADE_ORDER : NEW_GAME_UPGRADE_ORDER;
	}
	function monthlyMetaStandingFamilies(ownedFamilyIds) {
		if (ownedFamilyIds.has("herkow-plasma-chamber")) return {
			standing: END_GAME_HPC_STANDING,
			fillOrder: END_GAME_HPC_UPGRADE_ORDER
		};
		if (ownedFamilyIds.has("pn295")) return {
			standing: END_GAME_NO_HPC_STANDING,
			fillOrder: END_GAME_NO_HPC_UPGRADE_ORDER
		};
		return {
			standing: NEW_GAME_STANDING,
			fillOrder: NEW_GAME_UPGRADE_ORDER
		};
	}
	function getArtifactById(id) {
		return ARTIFACTS.find((a) => a.id === id);
	}
	function listArtifactNameEntries() {
		const seen = new Set();
		const entries = [];
		const push = (name, definition, tier) => {
			if (seen.has(name)) return;
			seen.add(name);
			entries.push({
				name,
				definition,
				tier
			});
		};
		for (const definition of ARTIFACTS) for (const [index, name] of definition.tierNames.entries()) {
			const tier = artifactTierAt(index);
			if (name && tier !== void 0) push(name, definition, tier);
		}
		for (const [name, alias] of Object.entries(TIER_NAME_ALIASES)) {
			const definition = getArtifactById(alias.id);
			if (definition) push(name, definition, alias.tier);
		}
		return entries.toSorted((left, right) => right.name.length - left.name.length);
	}
	function resolveArtifactByDisplayName(displayName) {
		const alias = TIER_NAME_ALIASES[displayName];
		if (alias) {
			const definition = getArtifactById(alias.id);
			if (definition) return {
				definition,
				tier: alias.tier
			};
		}
		for (const definition of ARTIFACTS) {
			const tier = artifactTierAt(definition.tierNames.findIndex((name) => name?.toLowerCase() === displayName.toLowerCase()));
			if (tier !== void 0) return {
				definition,
				tier
			};
		}
		const normalized = normalizeName$1(displayName);
		for (const definition of ARTIFACTS) {
			const tier = artifactTierAt(definition.tierNames.findIndex((name) => name !== void 0 && normalizeName$1(name) === normalized));
			if (tier !== void 0) return {
				definition,
				tier
			};
		}
	}
	function normalizeName$1(name) {
		return name.toLowerCase().replaceAll(/[`'’]/g, "").replaceAll(/\s+/g, " ").trim();
	}
	function getNumericEffect(definition, tier) {
		if (definition.effectUnit === "cosmetic") return 0;
		const value = definition.effects[tier];
		return typeof value === "number" ? value : 0;
	}
	function fragmentCostToUpgradeFrom(tier) {
		const next = artifactTierAt(tier + 1);
		return next === void 0 ? void 0 : FRAGMENT_COST_TO_TIER[next];
	}
	function displayNameFor(definition, tier) {
		return definition.tierNames[tier] ?? definition.id;
	}
	function utcAtHour(date, hour) {
		return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, 0, 0, 0));
	}
	function isUtcWeekday(date) {
		const day = date.getUTCDay();
		return day >= 1 && day <= 5;
	}
	function nextDiscordPollPostAt(now = new Date()) {
		for (let offset = 0; offset <= 7; offset += 1) {
			const post = utcAtHour(new Date(now.getTime() + offset * MS_PER_DAY$1), BASE_ACTIVITY.discordPollPostHourUtc);
			if (isUtcWeekday(post) && post.getTime() > now.getTime()) return post;
		}
		return utcAtHour(now, BASE_ACTIVITY.discordPollPostHourUtc);
	}
	function lastDiscordPollPostAt(now = new Date()) {
		for (let offset = 0; offset <= 7; offset += 1) {
			const post = utcAtHour(new Date(now.getTime() - offset * MS_PER_DAY$1), BASE_ACTIVITY.discordPollPostHourUtc);
			if (isUtcWeekday(post) && post.getTime() <= now.getTime()) return post;
		}
		return utcAtHour(now, BASE_ACTIVITY.discordPollPostHourUtc);
	}
	function msUntilNextDiscordPollPost(now = new Date()) {
		return Math.max(0, nextDiscordPollPostAt(now).getTime() - now.getTime());
	}
	function parseSteamAppId(value) {
		if (!value) return;
		const id = Number(value);
		return !Number.isSafeInteger(id) || id <= 0 ? void 0 : id;
	}
	function scrapeSteamAppIdFromDocument(document_) {
		for (const image of document_.querySelectorAll("img")) {
			const id = parseSteamAppId(/\/steam\/apps\/(\d{2,10})\//.exec(image.src)?.[1]);
			if (id !== void 0) return id;
		}
		for (const link of document_.querySelectorAll("a[href]")) {
			const href = link.getAttribute("href") ?? "";
			const fromRun = /^steam:\/\/run\/(\d{2,10})/i.exec(href);
			const fromStore = /store\.steampowered\.com\/app\/(\d{2,10})/i.exec(href);
			const id = parseSteamAppId(fromRun?.[1] ?? fromStore?.[1]);
			if (id !== void 0) return id;
		}
	}
	function steamFreeFromDetails(data) {
		if (data.is_free === true) return {
			isFree: true,
			permanent: true
		};
		const price = data.price_overview;
		return {
			isFree: price?.final === 0 || (price?.discount_percent ?? 0) >= 100,
			permanent: false
		};
	}
	function cacheTtlMs(entry) {
		if (entry.error) return STEAM_FREE_TTL_ERROR_MS;
		return entry.permanent ? STEAM_FREE_TTL_PERMANENT_MS : STEAM_FREE_TTL_PRICE_MS;
	}
	function isCacheFresh$1(entry) {
		if (!entry) return false;
		const cachedAt = Date.parse(entry.at);
		return Number.isFinite(cachedAt) && Date.now() - cachedAt < cacheTtlMs(entry);
	}
	async function loadSteamFreeCache() {
		const raw = await _GM.getValue(STEAM_FREE_CACHE_KEY);
		if (!raw) return {};
		if (typeof raw !== "string") return raw;
		try {
			const parsed = JSON.parse(raw);
			if (typeof parsed === "object" && parsed !== null) return parsed;
		} catch {
			return {};
		}
		return {};
	}
	async function saveSteamFreeCache(cache) {
		await _GM.setValue(STEAM_FREE_CACHE_KEY, JSON.stringify(cache));
	}
	function fetchSteamAppDetailsBatch(appIds) {
		const ids = [...new Set(appIds)].toSorted((left, right) => left - right);
		if (ids.length === 0) return Promise.resolve({});
		return new Promise((resolve) => {
			_GM_xmlhttpRequest({
				method: "GET",
				url: `https://store.steampowered.com/api/appdetails?appids=${ids.join(",")}&cc=us`,
				anonymous: true,
				timeout: 8e3,
				onload: (response) => {
					if (response.status < 200 || response.status >= 300) {
						resolve(void 0);
						return;
					}
					try {
						const parsed = JSON.parse(response.responseText);
						if (typeof parsed !== "object" || parsed === null) {
							resolve(void 0);
							return;
						}
						resolve(parsed);
					} catch {
						resolve(void 0);
					}
				},
				onerror: () => {
					resolve(void 0);
				},
				ontimeout: () => {
					resolve(void 0);
				}
			});
		});
	}
	async function lookupSteamIsCurrentlyFreeMany(appIds) {
		const unique = [...new Set(appIds)].toSorted((left, right) => left - right);
		const result = new Map();
		if (unique.length === 0) return result;
		const inflightKey = unique.join(",");
		if (inflightLookup$1.key === inflightKey && inflightLookup$1.promise !== void 0) return inflightLookup$1.promise;
		const promise = lookupSteamIsCurrentlyFreeManyUncached(unique, result);
		inflightLookup$1.key = inflightKey;
		inflightLookup$1.promise = promise;
		try {
			return await promise;
		} finally {
			if (inflightLookup$1.key === inflightKey) {
				delete inflightLookup$1.key;
				delete inflightLookup$1.promise;
			}
		}
	}
	async function lookupSteamIsCurrentlyFreeManyUncached(unique, result) {
		const cache = await loadSteamFreeCache();
		const missing = [];
		const nowIso = new Date().toISOString();
		for (const appId of unique) {
			const cached = cache[String(appId)];
			if (isCacheFresh$1(cached)) {
				result.set(appId, cached?.error ? void 0 : cached?.isFree);
				continue;
			}
			missing.push(appId);
		}
		if (missing.length === 0) return result;
		const payload = await fetchSteamAppDetailsBatch(missing);
		for (const appId of missing) {
			const key = String(appId);
			const entry = payload?.[key];
			if (!entry?.success || !entry.data) {
				cache[key] = {
					error: true,
					at: nowIso
				};
				result.set(appId, void 0);
				continue;
			}
			const parsed = steamFreeFromDetails(entry.data);
			const stored = {
				isFree: parsed.isFree,
				at: nowIso
			};
			if (parsed.permanent) stored.permanent = true;
			cache[key] = stored;
			result.set(appId, parsed.isFree);
		}
		await saveSteamFreeCache(cache);
		return result;
	}
	function requiresSteamFreeLookup(item) {
		return item.eligibility === "ineligible" && item.steamAppId !== void 0 && item.isFree === void 0;
	}
	function requiresSteamFreeHydrate(state) {
		if ((state.steamQuests?.quests ?? []).some((quest) => requiresSteamFreeLookup(quest))) return true;
		const event = state.communityEvent;
		return event !== void 0 && requiresSteamFreeLookup(communityEventFreeGate(event));
	}
	function communityEventFreeGate(event) {
		return {
			eligibility: event.playEligibility ?? "unknown",
			...event.steamAppId !== void 0 && { steamAppId: event.steamAppId },
			...event.isFree !== void 0 && { isFree: event.isFree },
			...event.libraryPending === true && { libraryPending: true }
		};
	}
	function applySteamFreeLookup(item, isFree) {
		if (isFree === true) return {
			...item,
			eligibility: "eligible",
			isFree: true,
			libraryPending: true
		};
		return isFree === false ? {
			...item,
			isFree: false
		} : item;
	}
	async function resolveSiteStateSteamFreeToPlay(next) {
		const quests = next.steamQuests?.quests ?? [];
		const event = next.communityEvent;
		const eventGate = event ? communityEventFreeGate(event) : void 0;
		const appIds = [];
		for (const quest of quests) if (requiresSteamFreeLookup(quest) && quest.steamAppId !== void 0) appIds.push(quest.steamAppId);
		if (eventGate && requiresSteamFreeLookup(eventGate) && eventGate.steamAppId !== void 0) appIds.push(eventGate.steamAppId);
		if (appIds.length === 0) return;
		const freeByAppId = await lookupSteamIsCurrentlyFreeMany(appIds);
		if (quests.length > 0) next.steamQuests = {
			scrapedAt: next.steamQuests?.scrapedAt ?? new Date().toISOString(),
			quests: quests.map((quest) => {
				return !requiresSteamFreeLookup(quest) || quest.steamAppId === void 0 ? quest : applySteamFreeLookup(quest, freeByAppId.get(quest.steamAppId));
			})
		};
		if (!event || !eventGate || !requiresSteamFreeLookup(eventGate) || eventGate.steamAppId === void 0) return;
		const upgraded = applySteamFreeLookup(eventGate, freeByAppId.get(eventGate.steamAppId));
		next.communityEvent = {
			...event,
			playEligibility: upgraded.eligibility,
			...upgraded.steamAppId !== void 0 && { steamAppId: upgraded.steamAppId },
			...upgraded.isFree !== void 0 && { isFree: upgraded.isFree },
			...upgraded.libraryPending === true && { libraryPending: true }
		};
	}
	function pageWindow() {
		try {
			return _unsafeWindow;
		} catch {}
		return globalThis;
	}
	function optionalDocumentNode(document_, key) {
		const value = Reflect.get(document_, key);
		if (typeof value !== "object" || !value) return;
		return value;
	}
	function documentBody(document_ = document) {
		return optionalDocumentNode(document_, "body");
	}
	function documentHead(document_ = document) {
		return optionalDocumentNode(document_, "head");
	}
	function firstNonEmpty(...values) {
		for (const value of values) if (typeof value === "string" && value !== "") return value;
		return "";
	}
	function asFiniteNumber(value) {
		if (typeof value === "number" && Number.isFinite(value)) return value;
		if (typeof value === "string" && value.trim() !== "") {
			const parsed = Number(value.replaceAll(",", ""));
			if (Number.isFinite(parsed)) return parsed;
		}
	}
	function readPageNumber(name) {
		try {
			return asFiniteNumber(Reflect.get(pageWindow(), name));
		} catch {
			return;
		}
	}
	function parseInlineNumber(document_, names) {
		const pattern = new RegExp(String.raw`(?:var\s+|window\.)?(?:${names.join("|")})\s*=\s*(\d+)`);
		for (const script of document_.querySelectorAll("script")) {
			const match = pattern.exec(script.textContent);
			if (match?.[1]) return Number(match[1]);
		}
	}
	function readPageArpTier(document_ = document) {
		if (document_ === document) {
			const tier = readPageNumber("arp_tier");
			if (tier !== void 0 && tier >= 0) return tier;
		}
		const fromScript = parseInlineNumber(document_, ["arp_tier"]);
		if (fromScript !== void 0) return fromScript;
		const tierImg = document_.querySelector("img[src*=\"/images/content/tier-tags/\"]");
		const tierMatch = /tier-tags\/(\d+)\.png/.exec(tierImg?.src ?? "");
		if (!tierMatch?.[1]) return;
		const tier = Number(tierMatch[1]);
		return Number.isFinite(tier) ? tier : void 0;
	}
	function readPageFragmentBalance(document_ = document) {
		if (document_ === document) {
			const fragments = readPageNumber("fragment_balance");
			if (fragments !== void 0 && fragments >= 0) return fragments;
		}
		const fromScript = parseInlineNumber(document_, ["fragment_balance"]);
		return fromScript !== void 0 && fromScript >= 0 ? fromScript : void 0;
	}
	function readPageRedeemableArp(document_ = document) {
		const names = [
			"arp_balance",
			"user_arp",
			"arp_points",
			"redeemable_arp"
		];
		if (document_ === document) for (const name of names) {
			const value = readPageNumber(name);
			if (value !== void 0 && value >= 0) return value;
		}
		const fromScript = parseInlineNumber(document_, names);
		return fromScript !== void 0 && fromScript >= 0 ? fromScript : void 0;
	}
	function giveawayKeyFromUnknown(value) {
		if (typeof value !== "object" || !value) return;
		const row = value;
		const id = row.giveaway_id ?? row.giveawayId ?? row.id;
		if (typeof id !== "string" && typeof id !== "number") return;
		const status = typeof row.status === "string" ? row.status : "";
		const entry = {
			giveawayId: String(id),
			status
		};
		const remaining = asFiniteNumber(row.remaining);
		if (remaining !== void 0) entry.remaining = remaining;
		return entry;
	}
	function readPageGiveawayKeys() {
		let raw;
		try {
			raw = pageWindow().giveawayKeys;
		} catch {
			return [];
		}
		if (!Array.isArray(raw)) return [];
		const keys = [];
		for (const item of raw) {
			const entry = giveawayKeyFromUnknown(item);
			if (entry) keys.push(entry);
		}
		return keys;
	}
	function giveawayKeyStatus(giveawayId) {
		return readPageGiveawayKeys().find((entry) => entry.giveawayId === giveawayId);
	}
	function readPageUsername() {
		try {
			const value = pageWindow().user_username;
			if (typeof value === "string" && value.trim() !== "") return value.trim();
		} catch {}
	}
	function pageText(document_ = document) {
		return documentBody(document_)?.textContent ?? "";
	}
	function isElementDisplayNone(element) {
		const styleAttribute = element.getAttribute("style") ?? "";
		if (/display:\s*none/i.test(styleAttribute)) return true;
		if (element instanceof HTMLElement && element.style.display === "none") return true;
		return false;
	}
	function isElementVisiblyHidden(element) {
		if (isElementDisplayNone(element) || element.hasAttribute("hidden") || element.getAttribute("aria-hidden") === "true") return true;
		const className = element.getAttribute("class") ?? "";
		if (/\b(d-none|hidden|hide|invisible)\b/i.test(className)) return true;
		const view = element.ownerDocument.defaultView;
		if (view && element instanceof view.HTMLElement) {
			const style = view.getComputedStyle(element);
			if (style.display === "none" || style.visibility === "hidden") return true;
		}
		return false;
	}
	function controlLabel(element) {
		return element.textContent.replaceAll(/\s+/g, " ").trim();
	}
	function findActivityCard(document_, title) {
		const header = [...document_.querySelectorAll("h2, h3, h4")].find((element) => title.test(element.textContent.trim()));
		return header ? header.closest(".user-profile__profile-card, .aa-card, [class*=\"profile-card\"]") ?? header.parentElement?.parentElement ?? void 0 : void 0;
	}
	function utcDateString$1(date = new Date()) {
		return date.toISOString().slice(0, 10);
	}
	function parseTimestamp$1(value) {
		if (!value) return NaN;
		const ms = Date.parse(value);
		return Number.isFinite(ms) ? ms : NaN;
	}
	function parseRedeemableArpText(text) {
		const match = /Redeemable ARP:\s*([\d,]+)/i.exec(text);
		if (!match?.[1]) return;
		const value = Number(match[1].replaceAll(",", ""));
		return Number.isFinite(value) ? value : void 0;
	}
	function scrapeRedeemableArpFromDocument(document_) {
		return readPageRedeemableArp(document_) ?? parseRedeemableArpText(pageText(document_));
	}
	function applyRedeemableArpFromDocument(next, document_) {
		const arp = scrapeRedeemableArpFromDocument(document_);
		if (arp === void 0) return;
		next.arpLog = {
			scrapedAt: next.arpLog?.scrapedAt ?? new Date().toISOString(),
			recent: next.arpLog?.recent ?? [],
			...next.arpLog,
			redeemableArp: arp
		};
	}
	function parseArpAmount(text) {
		const value = Number(text.replaceAll(",", "").replace(/^\+/, ""));
		return Number.isFinite(value) ? value : void 0;
	}
	function scrapeArpLogRowsFromTable(document_) {
		const entries = [];
		for (const row of document_.querySelectorAll(ARP_LOG_ROW_SELECTOR)) {
			const cols = [...row.children].map((element) => element.textContent.replaceAll(/\s+/g, " ").trim());
			const date = cols.find((col) => ARP_LOG_DATE_RE.test(col));
			const arpText = cols.findLast((col) => col !== date && ARP_LOG_AMOUNT_RE.test(col));
			const action = cols.find((col) => col.length > 0 && col !== date && col !== arpText && !ARP_LOG_TOGGLE_RE.test(col));
			if (!action || arpText === void 0) continue;
			const arp = parseArpAmount(arpText);
			if (arp === void 0) continue;
			const entry = {
				action,
				arp
			};
			if (date) entry.date = date;
			entries.push(entry);
		}
		return entries;
	}
	function scrapeArpLogRowsFromText(body) {
		const actionNames = [
			"Time On Site",
			"Game Prize",
			"Daily Login Calendar",
			"Daily Login Streak",
			"Discord Poll",
			"Steam Community Event Reward",
			"Steam Quest",
			"Steam Quests",
			"Twitch Passive",
			"Watch Twitch",
			"Community Event",
			"Forum Post",
			"Giveaway",
			"Battle Pass Reward",
			"Battle Pass",
			"Quest"
		].join("|");
		const rowPattern = new RegExp(String.raw`(${actionNames})\s+(\d+)\s+(\d{4}-\d{2}-\d{2})`, "gi");
		const entries = [];
		for (const match of body.matchAll(rowPattern)) {
			const entry = {
				action: match[1] ?? "Unknown",
				arp: Number(match[2])
			};
			if (match[3]) entry.date = match[3];
			entries.push(entry);
		}
		return entries;
	}
	function isArpLogDocumentReady(document_) {
		return Boolean(documentBody(document_)) && Boolean(document_.querySelector(`${ARP_LOG_ROW_SELECTOR}, ${ARP_LOG_AFTER_ROWS_SELECTOR}`));
	}
	function arpLogSignature(document_) {
		return isArpLogDocumentReady(document_) ? scrapeArpLogFromDocument(document_).recent.map((entry) => `${entry.date ?? ""}|${entry.action}|${entry.arp}`).join(";") : "";
	}
	async function waitForArpLogDocument(timeoutMs = 12e3) {
		if (isArpLogDocumentReady(document)) return;
		await new Promise((resolve) => {
			let isSettled = false;
			const observer = new MutationObserver(() => {
				if (isArpLogDocumentReady(document)) finish();
			});
			const timer = setTimeout(finish, timeoutMs);
			function finish() {
				if (isSettled) return;
				isSettled = true;
				observer.disconnect();
				clearTimeout(timer);
				resolve();
			}
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		});
	}
	function scrapeArpLogFromDocument(document_) {
		const body = pageText(document_);
		const state = {
			scrapedAt: new Date().toISOString(),
			recent: []
		};
		const redeemableArp = parseRedeemableArpText(body);
		if (redeemableArp !== void 0) state.redeemableArp = redeemableArp;
		const lifetime = /Lifetime ARP:\s*([\d,]+)/i.exec(body);
		if (lifetime?.[1]) state.lifetimeArp = Number(lifetime[1].replaceAll(",", ""));
		const todayTotal = /Total ARP earned today:\s*([\d,]+)/i.exec(body);
		if (todayTotal?.[1]) state.todayDelta = Number(todayTotal[1].replaceAll(",", ""));
		else {
			const plusMatch = /Redeemable ARP:[\s\S]{0,80}?\+\s*([\d,]+)/i.exec(body);
			if (plusMatch?.[1]) state.todayDelta = Number(plusMatch[1].replaceAll(",", ""));
		}
		const fromTable = scrapeArpLogRowsFromTable(document_);
		state.recent = fromTable.length > 0 ? fromTable : scrapeArpLogRowsFromText(body);
		return state;
	}
	function mergeArpLogScrapedAt(scraped, previous) {
		if (scraped.recent.length > 0) return scraped.scrapedAt;
		return previous.recent.length > 0 ? previous.scrapedAt : ARP_LOG_UNSEEN_SCRAPED_AT;
	}
	function mergeArpLogScrape(scraped, previous) {
		if (!previous) return scraped.recent.length === 0 ? {
			...scraped,
			scrapedAt: ARP_LOG_UNSEEN_SCRAPED_AT
		} : scraped;
		const seen = new Set();
		const recent = [];
		for (const entry of [...scraped.recent, ...previous.recent]) {
			const key = `${entry.date ?? ""}|${entry.action}|${entry.arp}`;
			if (seen.has(key)) continue;
			seen.add(key);
			recent.push(entry);
		}
		recent.sort((left, right) => (right.date ?? "").localeCompare(left.date ?? ""));
		const redeemableArp = scraped.redeemableArp ?? previous.redeemableArp;
		const lifetimeArp = scraped.lifetimeArp ?? previous.lifetimeArp;
		const todayDelta = scraped.todayDelta ?? previous.todayDelta;
		return {
			scrapedAt: mergeArpLogScrapedAt(scraped, previous),
			...redeemableArp !== void 0 && { redeemableArp },
			...lifetimeArp !== void 0 && { lifetimeArp },
			...todayDelta !== void 0 && { todayDelta },
			recent
		};
	}
	function serializePostBody(body, encoding) {
		if (encoding === "json") return JSON.stringify(body);
		const parameters = new URLSearchParams();
		for (const [key, value] of Object.entries(body)) {
			if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") continue;
			parameters.set(key, String(value));
		}
		return parameters.toString();
	}
	function resultFromResponse(status, parsed) {
		if (status < 200 || status >= 300) {
			const result = {
				ok: false,
				status,
				error: parsed?.message ?? `Request failed (${status})`
			};
			if (parsed?.message) result.message = parsed.message;
			return result;
		}
		if (parsed?.success === false) {
			const result = {
				ok: false,
				status,
				error: parsed.message ?? "Request rejected (slot may be on 24h cooldown or already set)."
			};
			if (parsed.message) result.message = parsed.message;
			return result;
		}
		const result = {
			ok: true,
			status
		};
		if (parsed?.message) result.message = parsed.message;
		return result;
	}
	async function postRequest(path, body, encoding) {
		try {
			const response = await fetch(path, {
				method: "POST",
				headers: {
					"Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
					Accept: "application/json, text/javascript, */*; q=0.01",
					"X-Requested-With": "XMLHttpRequest"
				},
				body: serializePostBody(body, encoding)
			});
			const text = await response.text();
			let parsed;
			try {
				parsed = JSON.parse(text);
			} catch {
				parsed = void 0;
			}
			return resultFromResponse(response.status, parsed);
		} catch (error) {
			return {
				ok: false,
				status: 0,
				error: error instanceof Error ? error.message : "Network error"
			};
		}
	}
	async function postJson(path, body) {
		return postRequest(path, body, "json");
	}
	async function postForm(path, body) {
		return postRequest(path, body, "form");
	}
	async function equipArtifact(artifactId, position) {
		const result = await postJson("/change-user-artifacts", {
			artifactId,
			position
		});
		if (result.ok) await recordSlotChange(position, artifactId);
		return result;
	}
	async function upgradeArtifact(artifactId) {
		return postJson("/upgrade-user-artifact", { artifactId });
	}
	async function claimBattlePassReward(path, body = {}) {
		return postForm(path, body);
	}
	async function startBattlePassReward(path, body = {}) {
		return postForm(path, body);
	}
	function pickStuckLockNudgeTarget(artifacts) {
		const maxed = artifacts.filter((artifact) => artifact.maxLevel || artifact.upgradeCost === 0);
		if (maxed.length === 0) return;
		const target = maxed.find((artifact) => /warrior script/i.test(artifact.displayName)) ?? maxed[0];
		if (!target) return;
		return {
			instanceId: target.instanceId,
			displayName: target.displayName
		};
	}
	async function nudgeStuckSlotLocks(artifacts) {
		const target = pickStuckLockNudgeTarget(artifacts);
		if (!target) {
			console.info("[Artifact Optimizer] Stuck-lock nudge skipped — no maxed 0-frag artifact");
			return;
		}
		const result = await upgradeArtifact(target.instanceId);
		console.info("[Artifact Optimizer] Stuck-lock nudge", {
			name: target.displayName,
			id: target.instanceId,
			ok: result.ok,
			message: result.message ?? result.error
		});
		return result;
	}
	async function applyLoadout(targets, currentlyEquipped) {
		const results = [];
		const applied = [];
		for (const target of targets) {
			if (currentlyEquipped.some((c) => c.artifactId === target.artifactId && c.position === target.position)) continue;
			const equipResult = await equipArtifact(target.artifactId, target.position);
			results.push(equipResult);
			if (!equipResult.ok) return {
				results,
				allOk: false,
				applied
			};
			applied.push(target);
		}
		return {
			results,
			allOk: results.every((result) => result.ok),
			applied
		};
	}
	function battlePassSeasonId(href) {
		if (!href) return;
		const match = BATTLE_PASS_SEASON_RE.exec(href);
		if (!match?.[1]) return;
		const seasonId = Number(match[1]);
		return Number.isSafeInteger(seasonId) && seasonId > 0 ? seasonId : void 0;
	}
	function battlePassControlCenterPath(href) {
		const seasonId = battlePassSeasonId(href);
		return seasonId === void 0 ? void 0 : `/control-center/battle-pass/${seasonId}`;
	}
	function highestBattlePassSeasonId(document_, selector) {
		let newest;
		for (const node of document_.querySelectorAll(selector)) {
			const seasonId = battlePassSeasonId(node.getAttribute("href") ?? void 0);
			if (seasonId === void 0) continue;
			if (newest === void 0 || seasonId > newest) newest = seasonId;
		}
		return newest;
	}
	function battlePassPathFromDocument(document_) {
		if (!document_) return;
		const seasonId = highestBattlePassSeasonId(document_, "a.um-nav-link[href*=\"/battle-pass/\"]") ?? highestBattlePassSeasonId(document_, ".bp-widget a[href*=\"/battle-pass/\"]") ?? highestBattlePassSeasonId(document_, "a[href*=\"/battle-pass/\"]");
		return seasonId === void 0 ? void 0 : `/control-center/battle-pass/${seasonId}`;
	}
	function newerBattlePassPath(current, document_) {
		const linked = battlePassPathFromDocument(document_);
		const linkedId = battlePassSeasonId(linked);
		const currentId = battlePassSeasonId(current);
		if (linked && linkedId !== void 0 && (currentId === void 0 || linkedId > currentId)) return linked;
		return current;
	}
	function isPublicBattlePassSeasonPage(options) {
		if (!options.ok || isLoginUrl(options.finalUrl)) return false;
		return /class=["'][^"']*\bbp-(?:landing|popup)\b/.test(options.html);
	}
	function isLoginUrl(finalUrl) {
		try {
			const pathname = new URL(finalUrl, "https://www.alienwarearena.com").pathname;
			return pathname === "/login" || pathname.startsWith("/login/");
		} catch {
			return false;
		}
	}
	async function isLivePublicBattlePassSeason(seasonId) {
		const response = await fetch(`/battle-pass/${seasonId}`, { headers: { Accept: "text/html" } });
		const html = response.ok ? await response.text() : "";
		return isPublicBattlePassSeasonPage({
			ok: response.ok,
			finalUrl: response.url || `/battle-pass/${seasonId}`,
			html
		});
	}
	async function newestLiveSeasonId(startId, isLiveSeason) {
		const lastId = startId + BATTLE_PASS_SEASON_LOOKAHEAD;
		let newest;
		const scan = async (seasonId) => {
			if (seasonId > lastId) return newest;
			try {
				if (await isLiveSeason(seasonId)) newest = seasonId;
				else if (newest !== void 0) return newest;
			} catch {
				return newest;
			}
			return scan(seasonId + 1);
		};
		return scan(startId);
	}
	async function discoverBattlePassPath(options = {}) {
		const shouldRememberPath = options.isLiveSeason === void 0;
		if (shouldRememberPath && options.force !== true && battlePassPathCache.path && Date.now() - battlePassPathCache.at < BATTLE_PASS_PATH_CACHE_MS) return battlePassPathCache.path;
		const hintedIds = [
			battlePassSeasonId(options.knownUrl),
			battlePassSeasonId(battlePassPathFromDocument(options.hintDocument)),
			battlePassSeasonId(battlePassPathFromDocument(document)),
			battlePassSeasonId(location.pathname)
		].filter((seasonId) => seasonId !== void 0);
		const newest = await newestLiveSeasonId(hintedIds.length > 0 ? Math.max(...hintedIds) : 1, options.isLiveSeason ?? isLivePublicBattlePassSeason);
		const path = newest === void 0 ? battlePassControlCenterPath(options.knownUrl) : `/control-center/battle-pass/${newest}`;
		if (shouldRememberPath && path) {
			battlePassPathCache.at = Date.now();
			battlePassPathCache.path = path;
		}
		return path;
	}
	function isStaticBattlePassPreview(document_) {
		return Boolean(document_.querySelector(".bp-landing--static, .bp-landing__login-prompt") && !document_.querySelector(".bp-popup__claim-btn, .bp-popup__claimed, form[data-claim-form]"));
	}
	function hasBattlePassClaimUi(document_) {
		return Boolean(document_.querySelector(".bp-popup__claim-btn, .bp-popup__claimed") ?? /Ready to claim/i.test(documentBody(document_)?.textContent ?? ""));
	}
	function hasBattlePassStartUi(document_) {
		return Boolean(document_.querySelector(".bp-header__start-btn, .bp-widget__start-form, .bp-widget__recap--start"));
	}
	function isFormElement(node) {
		if (!node) return false;
		return ("tag" in node && typeof node.tag === "string" ? node.tag : node.tagName).toLowerCase() === "form";
	}
	function battlePassStartForm(document_) {
		const fromWidget = document_.querySelector(".bp-widget__start-form") ?? void 0;
		if (isFormElement(fromWidget)) return fromWidget;
		const fromButton = document_.querySelector(".bp-header__start-btn")?.closest("form") ?? void 0;
		return isFormElement(fromButton) ? fromButton : void 0;
	}
	function scrapeBattlePassStartTarget(document_) {
		const form = battlePassStartForm(document_);
		if (!form) return;
		const trimmedPath = form.getAttribute("action")?.trim();
		if (!trimmedPath) return;
		const csrfToken = form.querySelector("input[name=\"_csrf_token\"]")?.value;
		const target = { startPath: trimmedPath };
		if (csrfToken) target.csrfToken = csrfToken;
		const body = {};
		for (const input of form.querySelectorAll("input[name]")) {
			const name = input.getAttribute("name")?.trim() ?? ("name" in input && typeof input.name === "string" ? input.name.trim() : "");
			if (!name || name === "_csrf_token") continue;
			body[name] = "value" in input && (typeof input.value === "string" || typeof input.value === "number") ? String(input.value) : "";
		}
		if (Object.keys(body).length > 0) target.body = body;
		return target;
	}
	function resolveBattlePassUrl(document_, pageUrl) {
		return battlePassControlCenterPath(pageUrl) ?? battlePassPathFromDocument(document_) ?? battlePassControlCenterPath(location.pathname);
	}
	function scrapeBattlePassTokens(state, document_, body) {
		const tokensMatch = /BATTLE TOKENS\s*([\d,]+)\s*\/\s*([\d,]+)/i.exec(body);
		if (tokensMatch?.[1] && tokensMatch[2]) {
			state.tokens = Number(tokensMatch[1].replaceAll(",", ""));
			state.tokensMax = Number(tokensMatch[2].replaceAll(",", ""));
		}
		const tokenCount = numberFromElement(document_, ".bp-header__token-count");
		const tokenTotal = numberFromElement(document_, ".bp-header__token-total");
		if (tokenCount !== void 0) state.tokens = tokenCount;
		if (tokenTotal !== void 0) state.tokensMax = tokenTotal;
	}
	function scrapeBattlePassFromDocument(document_, pageUrl) {
		if (isStaticBattlePassPreview(document_)) return;
		const url = resolveBattlePassUrl(document_, pageUrl);
		if (!url) return;
		if (hasBattlePassStartUi(document_)) {
			const state = {
				readyToClaim: 0,
				readyToClaimArp: 0,
				needsStart: true,
				url,
				scrapedAt: new Date().toISOString()
			};
			const startTarget = scrapeBattlePassStartTarget(document_);
			if (startTarget) state.startTarget = startTarget;
			scrapeBattlePassTokens(state, document_, pageText(document_));
			applyBattlePassEnd(state, document_);
			return state;
		}
		const body = pageText(document_);
		const popups = document_.querySelectorAll(".bp-popup[data-milestone-id]");
		if ((body.match(/Ready to claim/gi) ?? []).length === 0 && popups.length === 0) return;
		if (!hasBattlePassClaimUi(document_)) return;
		const readyClaims = listReadyClaimsFromDocument(document_);
		const { readyToClaim, readyToClaimArp } = countBattlePassClaims(document_);
		const arpTrack = countBattlePassArpTrack(document_);
		const state = {
			readyToClaim,
			readyToClaimArp,
			lockedArpBoosts: arpTrack.lockedArp,
			claimedArpBoosts: arpTrack.claimedArp,
			url,
			scrapedAt: new Date().toISOString()
		};
		if (readyClaims.length > 0) state.readyClaims = readyClaims;
		scrapeBattlePassTokens(state, document_, body);
		applyBattlePassEnd(state, document_);
		return state;
	}
	function numberFromElement(document_, selector) {
		const raw = document_.querySelector(selector)?.textContent.replaceAll(",", "").trim();
		if (!raw || !/^\d+$/.test(raw)) return;
		return Number(raw);
	}
	function battlePassEndsAtFromDocument(document_) {
		const raw = document_.querySelector(".bp-header__countdown[data-countdown], .bp-widget__countdown[data-countdown]")?.dataset.countdown?.trim();
		if (!raw) return;
		const endsAt = Date.parse(raw);
		return Number.isNaN(endsAt) ? void 0 : new Date(endsAt).toISOString();
	}
	function applyBattlePassEnd(state, document_) {
		const absolute = battlePassEndsAtFromDocument(document_);
		if (absolute) state.endsAt = absolute;
		applyBattlePassCountdown(state, pageText(document_));
	}
	function applyBattlePassCountdown(state, body) {
		const endsMatch = BATTLE_PASS_ENDS_RE.exec(body);
		if (!endsMatch?.[1]) return;
		const raw = endsMatch[1].replaceAll(/\s+/g, " ").trim();
		state.endsInText = raw;
		const remaining = parseBattlePassCountdownMs(raw);
		if (remaining !== void 0 && !state.endsAt) state.endsAt = new Date(Date.now() + remaining).toISOString();
	}
	function parseBattlePassCountdownMs(text) {
		const parts = text.trim().split(":").map((part) => Number(part.trim())).filter((part) => Number.isFinite(part));
		if (parts.length < 3 || parts.length > 4) return;
		const seconds = parts.at(-1) ?? 0;
		const minutes = parts.at(-2) ?? 0;
		const hours = parts.at(-3) ?? 0;
		return ((((parts.length === 4 ? parts[0] ?? 0 : 0) * 24 + hours) * 60 + minutes) * 60 + seconds) * 1e3;
	}
	function battlePassRemainingMs(battlePass, now = Date.now()) {
		if (!battlePass) return;
		if (battlePass.endsAt) {
			const endsAt = Date.parse(battlePass.endsAt);
			if (!Number.isNaN(endsAt)) return Math.max(0, endsAt - now);
		}
		if (!battlePass.endsInText || !battlePass.scrapedAt) return;
		const parsed = parseBattlePassCountdownMs(battlePass.endsInText);
		const scrapedAt = Date.parse(battlePass.scrapedAt);
		return parsed === void 0 || Number.isNaN(scrapedAt) ? void 0 : Math.max(0, parsed - (now - scrapedAt));
	}
	function mergeBattlePassScrape(scraped, previous) {
		const scrapedId = battlePassSeasonId(scraped.url);
		const previousId = battlePassSeasonId(previous?.url);
		if (previous && scrapedId !== void 0 && previousId !== void 0 && scrapedId < previousId) return previous;
		if (scraped.endsAt || !previous?.endsAt) return scraped;
		const merged = {
			...scraped,
			endsAt: previous.endsAt
		};
		if (!merged.endsInText && previous.endsInText) merged.endsInText = previous.endsInText;
		return merged;
	}
	function mergeBattlePassLiveScrape(live, previous) {
		if (!previous) return live;
		const liveAt = Date.parse(live.scrapedAt);
		const previousAt = Date.parse(previous.scrapedAt);
		if (!Number.isNaN(liveAt) && !Number.isNaN(previousAt) && liveAt < previousAt) return previous;
		const liveId = battlePassSeasonId(live.url);
		const previousId = battlePassSeasonId(previous.url);
		if (liveId !== void 0 && previousId !== void 0 && liveId === previousId && live.readyToClaim > previous.readyToClaim && !Number.isNaN(liveAt) && !Number.isNaN(previousAt) && liveAt - previousAt < LIVE_SCRAPE_CLAIM_RESURRECT_MS) return previous;
		return mergeBattlePassScrape(live, previous);
	}
	function applyBattlePassEndFromDocument(next, document_) {
		if (!next.battlePass) return;
		const battlePass = { ...next.battlePass };
		applyBattlePassEnd(battlePass, document_);
		next.battlePass = battlePass;
	}
	function applyBattlePassStartHintFromDocument(next, document_) {
		if (!hasBattlePassStartUi(document_)) return;
		const scraped = scrapeBattlePassFromDocument(document_, next.battlePass?.url ?? location.pathname);
		if (!scraped?.needsStart) return;
		next.battlePass = mergeBattlePassScrape(scraped, next.battlePass);
	}
	function popupMilestoneId(popup) {
		return popup.dataset.milestoneId ?? "";
	}
	function listReadyClaimsFromDocument(document_) {
		const claims = [];
		const popups = document_.querySelectorAll(".bp-popup[data-milestone-id]");
		for (const popup of popups) {
			if (!popupMilestoneId(popup)) continue;
			claims.push(...readyClaimsFromPopup(popup));
		}
		return uniqueReadyClaims(claims);
	}
	function readyClaimFromButton(button, popup) {
		const form = button.closest("form");
		const trimmedPath = form?.getAttribute("action")?.trim();
		const claimPath = trimmedPath === "" ? void 0 : trimmedPath;
		const csrfToken = form?.querySelector("input[name=\"_csrf_token\"]")?.value;
		const claim = {
			milestoneId: (form instanceof HTMLElement ? form.dataset.milestoneId : void 0) ?? popupMilestoneId(popup),
			isArp: isArpClaimPopup(popup)
		};
		if (claimPath) claim.claimPath = claimPath;
		if (csrfToken) claim.csrfToken = csrfToken;
		if (!claimPath) claim.body = {
			...datasetRecord(popup),
			...datasetRecord(button)
		};
		return claim;
	}
	function readyClaimsFromPopup(popup) {
		return [...popup.querySelectorAll(".bp-popup__claim-btn")].map((button) => readyClaimFromButton(button, popup));
	}
	function countBattlePassClaims(document_) {
		const readyClaims = listReadyClaimsFromDocument(document_);
		if (readyClaims.length > 0) return {
			readyToClaim: readyClaims.length,
			readyToClaimArp: readyClaims.filter((claim) => claim.isArp).length
		};
		if (document_.querySelectorAll(".bp-popup[data-milestone-id]").length > 0) return {
			readyToClaim: 0,
			readyToClaimArp: 0
		};
		const legacy = (pageText(document_).match(/Ready to claim/gi) ?? []).length;
		return {
			readyToClaim: legacy,
			readyToClaimArp: legacy
		};
	}
	function countBattlePassArpTrack(document_) {
		let readyArp = 0;
		let claimedArp = 0;
		let lockedArp = 0;
		for (const node of document_.querySelectorAll(".bp-popup[data-milestone-id]")) {
			const popup = node;
			if (!isArpClaimPopup(popup)) continue;
			if (popup.querySelector(".bp-popup__claim-btn")) readyArp += 1;
			else if (popup.querySelector(".bp-popup__claimed")) claimedArp += 1;
			else lockedArp += 1;
		}
		return {
			readyArp,
			claimedArp,
			lockedArp
		};
	}
	function isBattlePassArpRewardTitle(title) {
		const trimmed = title.trim();
		if (/ARP\s*(?:Mega\s*)?Boost/i.test(trimmed)) return true;
		return /^\d[\d,]*\s*ARP(?:\s|$)/i.test(trimmed) && !/\bRequired\b/i.test(trimmed);
	}
	function battlePassPopupTitle(popup) {
		return popup.querySelector(".bp-popup__title")?.textContent.trim() ?? "";
	}
	function isArpClaimPopup(popup) {
		return isBattlePassArpRewardTitle(battlePassPopupTitle(popup));
	}
	function claimIdentity(claim) {
		return claim.claimPath ?? claim.milestoneId;
	}
	function uniqueReadyClaims(claims) {
		const seen = new Set();
		const unique = [];
		for (const claim of claims) {
			const key = claimIdentity(claim);
			if (!key || seen.has(key)) continue;
			seen.add(key);
			unique.push(claim);
		}
		return unique;
	}
	function claimButtonIdentity(button, popup) {
		return firstNonEmpty(button.closest("form")?.getAttribute("action")?.trim() ?? void 0, popup.dataset.milestoneId);
	}
	function pushUniqueClaimButton(items, seen, button, popup) {
		const key = claimButtonIdentity(button, popup);
		if (!key || seen.has(key)) return;
		seen.add(key);
		items.push({
			button,
			popup
		});
	}
	function listBattlePassClaimButtons(options = {}) {
		const document_ = options.document ?? document;
		const shouldSkipArpBoosts = options.shouldSkipArpBoosts === true;
		const popups = document_.querySelectorAll(".bp-popup[data-milestone-id]");
		const items = [];
		const seen = new Set();
		for (const popup of popups) {
			const popupElement = popup;
			if (shouldSkipArpBoosts && isArpClaimPopup(popupElement)) continue;
			for (const button of popupElement.querySelectorAll(".bp-popup__claim-btn")) pushUniqueClaimButton(items, seen, button, popupElement);
		}
		return items;
	}
	function delay$3(ms) {
		return new Promise((resolve) => {
			setTimeout(resolve, ms);
		});
	}
	function waitWhile(isWaiting, timeoutMs) {
		const startedAt = Date.now();
		return new Promise((resolve) => {
			const poll = () => {
				if (!isWaiting() || Date.now() - startedAt >= timeoutMs) {
					resolve();
					return;
				}
				setTimeout(poll, 100);
			};
			poll();
		});
	}
	function jsonishId(value) {
		return /^\d+$/.test(value) ? Number(value) : value;
	}
	function datasetRecord(element) {
		const record = {};
		for (const [key, value] of Object.entries(element.dataset)) {
			if (value === void 0 || value === "") continue;
			record[key] = jsonishId(value);
		}
		return record;
	}
	function isBattlePassClaimPath(path) {
		const normalized = path.toLowerCase();
		if (/giveaway|marketplace|ucf\/show|community-giveaway|vote\//.test(normalized)) return false;
		const hasClaim = normalized.includes("claim");
		const hasBattlePass = /battle-?pass/.test(normalized);
		const hasMilestone = normalized.includes("milestone");
		return hasClaim && (hasBattlePass || hasMilestone);
	}
	function endpointFromHref(raw) {
		let path = raw.trim();
		try {
			const url = new URL(path, location.origin);
			if (url.origin !== location.origin) return;
			path = `${url.pathname}${url.search}`;
		} catch {
			return;
		}
		if (!isBattlePassClaimPath(path)) return;
		const hasIdInPath = /\/\d+\/?$/.test(urlPathname(path));
		return {
			path: hasIdInPath ? path.replace(/\/\d+\/?$/, "") : path,
			hasIdInPath,
			idParameter: "milestoneId"
		};
	}
	function urlPathname(path) {
		const q = path.indexOf("?");
		return q === -1 ? path : path.slice(0, q);
	}
	function firstClaimEndpoint(candidates) {
		for (const candidate of candidates) {
			if (!candidate) continue;
			const endpoint = endpointFromHref(candidate);
			if (endpoint) return endpoint;
		}
	}
	function endpointFromClaimMarkup(document_) {
		const claimButtons = listBattlePassClaimButtons({ document: document_ });
		for (const item of claimButtons) {
			const endpoint = firstClaimEndpoint([
				item.button.closest("form")?.getAttribute("action") ?? void 0,
				item.button.getAttribute("href") ?? void 0,
				item.button.getAttribute("formaction") ?? void 0,
				item.button.dataset.url,
				item.button.dataset.href,
				item.button.dataset.action,
				item.popup.dataset.url,
				item.popup.dataset.href,
				item.popup.dataset.claimUrl
			]);
			if (endpoint) return endpoint;
		}
	}
	function idParameterFromSource(source) {
		const match = /(?:milestoneId|milestone_id|rewardId)\s*:/i.exec(source);
		return /rewardId/i.test(match?.[0] ?? "") ? "rewardId" : "milestoneId";
	}
	function endpointFromQuotedPath(path, source, hasIdInPathHint = false) {
		if (!isBattlePassClaimPath(path)) return;
		const hasIdInPath = hasIdInPathHint || /\/\d+\/?$/.test(urlPathname(path)) || /\$\{|\{id\}|\{milestone/i.test(path);
		return {
			path: hasIdInPath ? path.replace(/\/\d+\/?$/, "").replace(/\/$/, "") : path,
			hasIdInPath,
			idParameter: idParameterFromSource(source)
		};
	}
	function endpointFromScripts(source) {
		const concat = /['"](\/[^'"]*(?:claim[^'"]*(?:battle|milestone)|(?:battle-pass|milestone)[^'"]*claim)[^'"]*)['"]\s*\+/i.exec(source);
		if (concat?.[1]) {
			const fromConcat = endpointFromQuotedPath(concat[1], source, true);
			if (fromConcat) return fromConcat;
		}
		for (const match of source.matchAll(/['"](\/[^'"]*(?:claim[^'"]*(?:battle|milestone)|(?:battle-pass|milestone)[^'"]*claim)[^'"]*)['"]/gi)) {
			const endpoint = endpointFromQuotedPath(match[1] ?? "", source);
			if (endpoint) return endpoint;
		}
		for (const match of source.matchAll(/(?:\.post|\.ajax|fetch)\(\s*['"](\/[^'"]+)['"]/gi)) {
			const endpoint = endpointFromQuotedPath(match[1] ?? "", source);
			if (endpoint) return endpoint;
		}
	}
	function collectInlineScriptText(document_) {
		return [...document_.querySelectorAll("script:not([src])")].map((script) => script.textContent).join("\n");
	}
	function pageScriptUrls(document_) {
		const urls = [];
		const add = (raw) => {
			if (!raw) return;
			try {
				const url = new URL(raw, location.origin);
				if (url.origin !== location.origin) return;
				urls.push(url.href);
			} catch {}
		};
		for (const script of document_.querySelectorAll("script[src]")) add(script.getAttribute("src") ?? void 0);
		for (const link of document_.querySelectorAll("link[rel=\"preload\"][as=\"script\"], link[as=\"script\"]")) add(link.getAttribute("href") ?? void 0);
		return [...new Set(urls)].filter((href) => !/jquery|bootstrap|gtag|gtm|recaptcha|cloudflare|analytics|hotjar|sentry/i.test(href)).slice(0, 24);
	}
	function endpointFromJquery(document_) {
		const readEvents = (document_.defaultView ?? void 0)?.jQuery?._data;
		if (typeof readEvents !== "function") return;
		const roots = [...document_.querySelectorAll(".bp-popup__claim-btn"), document_];
		if (documentBody(document_)) roots.push(document_.body);
		for (const root of roots) {
			const found = endpointFromScripts((readEvents(root, "events")?.click ?? []).map((entry) => String(entry.handler ?? "")).join("\n"));
			if (found) return found;
		}
	}
	async function endpointFromPageScripts(document_) {
		const hrefs = pageScriptUrls(document_);
		const search = async (index) => {
			const href = hrefs[index];
			if (href === void 0) return;
			try {
				const text = await (await fetch(href)).text();
				const handlerAt = text.search(/bp-popup__claim-btn|claim-btn/i);
				const fromFile = handlerAt >= 0 ? endpointFromScripts(text.slice(Math.max(0, handlerAt - 2e3), handlerAt + 4e3)) ?? endpointFromScripts(text) : endpointFromScripts(text);
				if (fromFile) return fromFile;
			} catch {}
			return search(index + 1);
		};
		return search(0);
	}
	async function fetchBattlePassDocument(path) {
		const resolved = path ?? await discoverBattlePassPath({ knownUrl: battlePassControlCenterPath(location.pathname) });
		if (!resolved) return;
		try {
			const response = await fetch(resolved, { headers: { Accept: "text/html" } });
			return response.ok ? new DOMParser().parseFromString(await response.text(), "text/html") : void 0;
		} catch {
			return;
		}
	}
	function cacheClaimEndpoint(endpoint) {
		claimEndpointCache.value = endpoint;
		console.info("[AWA Toolkit] Battle Pass claim POST", endpoint.path, endpoint.hasIdInPath ? "(id in path)" : "");
		return endpoint;
	}
	async function searchDocumentForClaimEndpoint(document_) {
		return endpointFromClaimMarkup(document_) ?? endpointFromScripts(collectInlineScriptText(document_)) ?? endpointFromJquery(document_) ?? await endpointFromPageScripts(document_);
	}
	async function discoverBattlePassClaimEndpoint(document_) {
		if (claimEndpointCache.value) return claimEndpointCache.value;
		if (document_) {
			const found = await searchDocumentForClaimEndpoint(document_);
			if (found) return cacheClaimEndpoint(found);
		}
		if (!location.pathname.includes("/battle-pass") && !Boolean(document_ && document_ !== document)) {
			const fetched = await fetchBattlePassDocument();
			if (fetched) {
				const found = await searchDocumentForClaimEndpoint(fetched);
				if (found) return cacheClaimEndpoint(found);
			}
		}
	}
	function resolveClaimPath(endpoint, milestoneId) {
		if (!endpoint.hasIdInPath) return endpoint.path;
		const trimmed = endpoint.path.replace(/\/$/, "");
		return trimmed.endsWith(`/${milestoneId}`) ? trimmed : `${trimmed}/${milestoneId}`;
	}
	function resolveClaimBody(endpoint, claim) {
		if (claim.csrfToken) return { _csrf_token: claim.csrfToken };
		const body = { ...claim.body };
		if (endpoint && body[endpoint.idParameter] === void 0) body[endpoint.idParameter] = jsonishId(claim.milestoneId);
		return body;
	}
	function claimKey(claim) {
		return claimIdentity(claim);
	}
	function claimPostPath(claim, endpoint) {
		if (claim.claimPath) return claim.claimPath;
		return endpoint && claim.milestoneId ? resolveClaimPath(endpoint, claim.milestoneId) : void 0;
	}
	async function claimReadyViaApi(claims, endpoint) {
		const seen = new Set();
		const postedPaths = new Set();
		const queue = [];
		for (const claim of uniqueReadyClaims(claims)) {
			const path = claimPostPath(claim, endpoint);
			const key = claimKey(claim);
			if (!path || seen.has(key)) continue;
			seen.add(key);
			queue.push({
				path,
				claim
			});
		}
		const postAt = async (index, claimed) => {
			const item = queue[index];
			if (!item) return claimed;
			if (index > 0) await delay$3(CLAIM_QUEUE_GAP_MS);
			const result = await claimBattlePassReward(item.path, resolveClaimBody(endpoint, item.claim));
			postedPaths.add(item.path);
			return postAt(index + 1, result.ok ? claimed + 1 : claimed);
		};
		return {
			claimed: await postAt(0, 0),
			postedPaths
		};
	}
	function claimsFromLiveButtons(items) {
		return uniqueReadyClaims(items.map((item) => readyClaimFromButton(item.button, item.popup)));
	}
	async function clickRemainingClaimButtons(document_, options = {}) {
		const attempted = new WeakSet();
		const skipPaths = options.skipPaths ?? new Set();
		const clickNext = async (claimed, hasClicked) => {
			if (claimed >= 40) return claimed;
			const next = listBattlePassClaimButtons({
				document: document_,
				...options.shouldSkipArpBoosts !== void 0 && { shouldSkipArpBoosts: options.shouldSkipArpBoosts }
			}).find((item) => {
				if (!item.button.isConnected || attempted.has(item.button)) return false;
				const path = claimButtonIdentity(item.button, item.popup);
				return !path || !skipPaths.has(path);
			});
			if (!next) return claimed;
			attempted.add(next.button);
			const { button, popup } = next;
			const path = claimButtonIdentity(button, popup);
			if (path) skipPaths.add(path);
			if (hasClicked) await delay$3(CLAIM_QUEUE_GAP_MS);
			if (button.offsetParent === null) {
				popup.click();
				await delay$3(250);
			}
			button.click();
			await waitWhile(() => button.isConnected && popup.contains(button), 4e3);
			const didClaim = !button.isConnected || !popup.contains(button);
			return clickNext(didClaim ? claimed + 1 : claimed, true);
		};
		return clickNext(0, false);
	}
	function waitForBattlePassClaimButtons(document_, options = {}, timeoutMs = 8e3) {
		const startedAt = Date.now();
		const countButtons = () => listBattlePassClaimButtons({
			document: document_,
			...options.shouldSkipArpBoosts !== void 0 && { shouldSkipArpBoosts: options.shouldSkipArpBoosts }
		}).length;
		return new Promise((resolve) => {
			const poll = () => {
				const count = countButtons();
				if (count > 0) {
					resolve(count);
					return;
				}
				if (Date.now() - startedAt >= timeoutMs) {
					resolve(countButtons());
					return;
				}
				setTimeout(poll, 250);
			};
			poll();
		});
	}
	function startPostBody(target) {
		const body = { ...target.body };
		if (target.csrfToken) body._csrf_token = target.csrfToken;
		return body;
	}
	async function startBattlePassEnrollment(options = {}) {
		const isOnBattlePassPage = location.pathname.includes("/battle-pass");
		let document_;
		if (isOnBattlePassPage) {
			await waitForBattlePassDocument();
			document_ = document;
		} else document_ = await fetchBattlePassDocument(options.battlePassPath);
		if (!document_) return {
			started: false,
			error: "Could not load Battle Pass."
		};
		const target = options.startTarget ?? scrapeBattlePassStartTarget(document_);
		if (!target) {
			const alreadyStarted = scrapeBattlePassFromDocument(document_, options.battlePassPath ?? location.pathname);
			if (alreadyStarted && alreadyStarted.needsStart !== true) return {
				started: true,
				battlePass: alreadyStarted
			};
			return {
				started: false,
				error: "Start Battle Pass form not found."
			};
		}
		const result = await startBattlePassReward(target.startPath, startPostBody(target));
		if (!result.ok) return {
			started: false,
			error: result.error ?? "Start Battle Pass request failed."
		};
		let after;
		if (isOnBattlePassPage) {
			await waitForBattlePassDocument();
			after = scrapeBattlePassFromDocument(document, location.pathname);
		} else after = scrapeBattlePassFromDocument(await fetchBattlePassDocument(options.battlePassPath) ?? document_, options.battlePassPath);
		if (after && after.needsStart !== true) return {
			started: true,
			battlePass: after
		};
		const fallback = {
			readyToClaim: 0,
			readyToClaimArp: 0,
			url: options.battlePassPath ?? after?.url ?? battlePassControlCenterPath(location.pathname) ?? target.startPath,
			scrapedAt: new Date().toISOString()
		};
		if (after?.endsAt) fallback.endsAt = after.endsAt;
		if (after?.endsInText) fallback.endsInText = after.endsInText;
		return {
			started: true,
			battlePass: after ?? fallback
		};
	}
	async function claimAllBattlePassRewards(options = {}) {
		const shouldSkipArpBoosts = options.shouldSkipArpBoosts === true;
		const isOnBattlePassPage = location.pathname.includes("/battle-pass");
		if (isOnBattlePassPage) await waitForBattlePassClaimButtons(document, { shouldSkipArpBoosts });
		const liveDocument = isOnBattlePassPage ? document : void 0;
		let fetchedDocument;
		let targets;
		if (isOnBattlePassPage) targets = claimsFromLiveButtons(listBattlePassClaimButtons({
			document,
			shouldSkipArpBoosts
		}));
		else {
			fetchedDocument = await fetchBattlePassDocument(await discoverBattlePassPath({ knownUrl: options.battlePassPath }));
			targets = fetchedDocument ? listReadyClaimsFromDocument(fetchedDocument).filter((claim) => !shouldSkipArpBoosts || !claim.isArp) : [];
			if (targets.every((claim) => !claim.claimPath)) targets = (options.readyClaims ?? []).filter((claim) => Boolean(claim.claimPath) && (!shouldSkipArpBoosts || !claim.isArp));
		}
		const endpoint = await discoverBattlePassClaimEndpoint(liveDocument ?? fetchedDocument);
		const posted = targets.length > 0 ? await claimReadyViaApi(targets, endpoint) : {
			claimed: 0,
			postedPaths: new Set()
		};
		let claimed = posted.claimed;
		if (isOnBattlePassPage) {
			await waitWhile(() => listBattlePassClaimButtons({
				document,
				shouldSkipArpBoosts
			}).length > 0, 1500);
			let remaining = listBattlePassClaimButtons({
				document,
				shouldSkipArpBoosts
			}).length;
			if (remaining > 0) {
				claimed += await clickRemainingClaimButtons(document, {
					shouldSkipArpBoosts,
					skipPaths: posted.postedPaths
				});
				await waitWhile(() => listBattlePassClaimButtons({
					document,
					shouldSkipArpBoosts
				}).length > 0, 1500);
				remaining = listBattlePassClaimButtons({
					document,
					shouldSkipArpBoosts
				}).length;
			}
			return {
				claimed,
				remaining
			};
		}
		const uniqueTargets = new Set(targets.map((claim) => claimIdentity(claim))).size;
		return {
			claimed,
			remaining: Math.max(0, uniqueTargets - claimed)
		};
	}
	function battlePassClaimableArp(battlePass) {
		return battlePass?.readyToClaimArp ?? 0;
	}
	function battlePassLockedArpBoosts(battlePass) {
		return battlePass?.lockedArpBoosts ?? 0;
	}
	function battlePassReadyNonArp(battlePass) {
		const ready = battlePass?.readyToClaim ?? 0;
		return Math.max(0, ready - battlePassClaimableArp(battlePass));
	}
	function shouldSkipArpInBattlePassClaimAll(battlePass, shouldWaitForAllArpSwap) {
		return shouldWaitForAllArpSwap && battlePassClaimableArp(battlePass) > 0;
	}
	function shouldShowBattlePassClaimAll(battlePass, shouldWaitForAllArpSwap) {
		if (battlePassReadyNonArp(battlePass) > 0) return true;
		return (battlePass?.readyToClaim ?? 0) > 0 && !shouldWaitForAllArpSwap;
	}
	function battlePassClaimButtonLabel(shouldSkipArpBoosts, options) {
		if (shouldSkipArpBoosts) return options?.compact === true ? "Claim non-ARP" : "Claim non-ARP (hold Boosts)";
		return options?.compact === true ? "Claim all BP" : "Claim all";
	}
	function scrapeBattlePass() {
		return location.pathname.includes("/battle-pass") ? scrapeBattlePassFromDocument(document, location.pathname) : void 0;
	}
	function isBattlePassDocumentReady(document_) {
		return hasBattlePassClaimUi(document_) || hasBattlePassStartUi(document_);
	}
	function isBattlePassLiveScrapeSettled(document_) {
		if (hasBattlePassStartUi(document_)) return true;
		if (!isBattlePassDocumentReady(document_)) return false;
		if (document_.querySelector(".bp-popup__claim-btn")) return true;
		return battlePassLiveWait.claimButtonsSettled;
	}
	async function waitForBattlePassDocument(timeoutMs = 12e3) {
		battlePassLiveWait.claimButtonsSettled = false;
		if (!isBattlePassDocumentReady(document)) await new Promise((resolve) => {
			let isSettled = false;
			const observer = new MutationObserver(() => {
				if (isBattlePassDocumentReady(document)) finish();
			});
			const timer = setTimeout(finish, timeoutMs);
			function finish() {
				if (isSettled) return;
				isSettled = true;
				observer.disconnect();
				clearTimeout(timer);
				resolve();
			}
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		});
		if (!hasBattlePassStartUi(document)) await waitForBattlePassClaimButtons(document, {}, 4e3);
		battlePassLiveWait.claimButtonsSettled = true;
	}
	function battlePassClaimSignature(document_) {
		const { readyToClaim, readyToClaimArp } = countBattlePassClaims(document_);
		const { claimedArp, lockedArp } = countBattlePassArpTrack(document_);
		return `${readyToClaim}:${readyToClaimArp}:${lockedArp}:${claimedArp}:${hasBattlePassStartUi(document_) ? "1" : "0"}`;
	}
	function markBattlePassPageVisit(at = new Date().toISOString()) {
		try {
			sessionStorage.setItem(BP_VISIT_AT_KEY, at);
		} catch {}
	}
	function peekBattlePassPageVisitAt() {
		try {
			return sessionStorage.getItem(BP_VISIT_AT_KEY) ?? void 0;
		} catch {
			return;
		}
	}
	function isBattlePassVisitNewerThanScrape(battlePass) {
		const visitAt = peekBattlePassPageVisitAt();
		if (!visitAt) return false;
		const visitMs = Date.parse(visitAt);
		if (Number.isNaN(visitMs)) return false;
		const scrapedMs = Date.parse(battlePass?.scrapedAt ?? "");
		return Number.isNaN(scrapedMs) || visitMs > scrapedMs;
	}
	function isBattlePassState(value) {
		return typeof value === "object" && value !== null && typeof value.url === "string" && typeof value.scrapedAt === "string" && typeof value.readyToClaim === "number" && typeof value.readyToClaimArp === "number";
	}
	function stashBattlePassLiveScrape(document_ = document, pageUrl = location.pathname) {
		if (!pageUrl.includes("/battle-pass")) return;
		if (!isBattlePassLiveScrapeSettled(document_)) return;
		const scraped = scrapeBattlePassFromDocument(document_, pageUrl);
		if (!scraped) return;
		try {
			sessionStorage.setItem(BP_LIVE_SCRAPE_KEY, JSON.stringify(scraped));
		} catch {}
	}
	function takeBattlePassLiveScrape() {
		try {
			const raw = sessionStorage.getItem(BP_LIVE_SCRAPE_KEY);
			if (!raw) return;
			sessionStorage.removeItem(BP_LIVE_SCRAPE_KEY);
			const parsed = JSON.parse(raw);
			return isBattlePassState(parsed) ? parsed : void 0;
		} catch {
			return;
		}
	}
	function clearBattlePassLiveScrape() {
		try {
			sessionStorage.removeItem(BP_LIVE_SCRAPE_KEY);
		} catch {}
	}
	function hasSteamLibrarySyncControl(document_) {
		return Boolean(document_.querySelector(".btn-check-owned-games")) || [...document_.querySelectorAll("a, button")].some((element) => STEAM_LIBRARY_SYNC_LABEL.test(controlLabel(element)));
	}
	function hasSteamOwnershipDenialText(document_) {
		return STEAM_OWNERSHIP_DENIAL.test(pageText(document_));
	}
	function isChooseYourOwnGameQuest(quest) {
		return /choose[- ]your[- ]own[- ]game/i.test(`${quest.name} ${quest.href ?? ""}`);
	}
	function steamQuestStatusFromText(text) {
		const trimmed = text.trim();
		if (/^complete$/i.test(trimmed)) return "complete";
		return /^incomplete$/i.test(trimmed) ? "incomplete" : void 0;
	}
	function steamQuestEligibilityFromStatusText(text, quest) {
		if (/unavailable|ineligible|locked|not owned|unowned/i.test(text.trim())) return "ineligible";
		return isChooseYourOwnGameQuest(quest) ? "eligible" : "unknown";
	}
	function parseSteamQuestRewardArp(text) {
		const compact = text.replaceAll(",", "");
		const arpAt = compact.toUpperCase().indexOf(" ARP");
		if (arpAt === -1) return;
		const amountToken = compact.slice(0, arpAt).trim().split(" ").at(-1);
		const reward = Number(amountToken);
		return Number.isFinite(reward) && reward > 0 ? reward : void 0;
	}
	function pathnameFromHref$1(href) {
		if (!href) return;
		try {
			return new URL(href, "https://na.alienwarearena.com").pathname;
		} catch {
			return href.startsWith("/") ? href : void 0;
		}
	}
	function buildSteamQuestRow(options) {
		const { name, href, rewardArp, statusText, id } = options;
		const identity = {
			name,
			...href && { href }
		};
		const status = steamQuestStatusFromText(statusText) ?? "incomplete";
		const row = {
			name,
			rewardArp,
			status,
			eligibility: status === "complete" ? "eligible" : steamQuestEligibilityFromStatusText(statusText, identity)
		};
		if (id) row.id = id;
		if (href) row.href = href;
		return row;
	}
	function parseSteamQuestRowFromStatusCell(card, statusCell) {
		const id = statusCell.id.startsWith(STEAM_QUEST_STATUS_ID_PREFIX) ? statusCell.id.slice(35) : void 0;
		const row = statusCell.closest("tr") ?? statusCell.parentElement;
		if (!row) return;
		const questLink = row.querySelector("a[href*=\"/steam/quests/\"]");
		const name = firstNonEmpty(questLink?.textContent.replaceAll(/\s+/g, " ").trim(), row.querySelector("a")?.textContent.replaceAll(/\s+/g, " ").trim());
		if (!name) return;
		const rewardArp = parseSteamQuestRewardArp((id ? card.querySelector(`#control-center__steam-quest-reward-${id}`) : void 0)?.textContent ?? row.textContent);
		if (rewardArp === void 0) return;
		const href = pathnameFromHref$1(questLink?.getAttribute("href") ?? void 0);
		return buildSteamQuestRow({
			name,
			rewardArp,
			statusText: statusCell.textContent.trim(),
			...id && { id },
			...href && { href }
		});
	}
	function parseSteamQuestRowFromTableRow(row) {
		const questLink = row.querySelector("a[href*=\"/steam/quests/\"]");
		const name = questLink?.textContent.replaceAll(/\s+/g, " ").trim();
		if (!name) return;
		const rewardArp = parseSteamQuestRewardArp(row.textContent);
		if (rewardArp === void 0) return;
		const statusCell = [...row.querySelectorAll("td")].find((cell) => steamQuestStatusFromText(cell.textContent));
		const href = pathnameFromHref$1(questLink?.getAttribute("href") ?? void 0);
		return buildSteamQuestRow({
			name,
			rewardArp,
			statusText: statusCell?.textContent.trim() ?? "",
			...href && { href }
		});
	}
	function scrapeSteamQuestRowsFromDocument(document_) {
		const card = findActivityCard(document_, /^Steam Quests$/i);
		if (!card) return [];
		const fromStatusIds = [...card.querySelectorAll("[id^=\"control-center__steam-quest-status-\"]")].map((cell) => parseSteamQuestRowFromStatusCell(card, cell)).filter((row) => row !== void 0);
		return fromStatusIds.length > 0 ? fromStatusIds : [...card.querySelectorAll("tr")].map((row) => parseSteamQuestRowFromTableRow(row)).filter((row) => row !== void 0);
	}
	function steamQuestsCapFromRows(quests) {
		if (quests.length === 0) return;
		return remainingSteamQuestRowsFromList(quests).length > 0 ? "available" : "capped";
	}
	function steamQuestRowKey(row) {
		return row.id ?? row.href ?? row.name.toLowerCase();
	}
	function mergeSteamQuestRows(scraped, previous) {
		if (!previous || previous.length === 0) return scraped;
		const priorByKey = new Map(previous.map((row) => [steamQuestRowKey(row), row]));
		return scraped.map((row) => {
			const prior = priorByKey.get(steamQuestRowKey(row));
			if (!prior || row.eligibility !== "unknown" || prior.status !== row.status) return row;
			const merged = {
				...row,
				eligibility: prior.eligibility
			};
			if (prior.steamAppId !== void 0) merged.steamAppId = prior.steamAppId;
			if (prior.isFree !== void 0) merged.isFree = prior.isFree;
			if (prior.libraryPending === true) merged.libraryPending = true;
			if (prior.eligibilityCheckedAt !== void 0) merged.eligibilityCheckedAt = prior.eligibilityCheckedAt;
			return merged;
		});
	}
	function remainingSteamQuestRowsFromList(quests) {
		return quests.filter((quest) => quest.status === "incomplete" && quest.eligibility !== "ineligible");
	}
	function remainingSteamQuestRows(siteState) {
		return remainingSteamQuestRowsFromList(siteState.steamQuests?.quests ?? []);
	}
	function remainingSteamQuestRewards(siteState) {
		return scrapedRemainingSteamQuestRewards(siteState) ?? [...BASE_ACTIVITY.steamQuestBases];
	}
	function scrapedRemainingSteamQuestRewards(siteState) {
		const quests = siteState.steamQuests?.quests;
		return !quests || quests.length === 0 ? void 0 : remainingSteamQuestRowsFromList(quests).map((quest) => quest.rewardArp);
	}
	function isSteamQuestEligibilityCheckStale(quest, nowMs = Date.now()) {
		if (!quest.eligibilityCheckedAt) return true;
		const at = Date.parse(quest.eligibilityCheckedAt);
		return Number.isNaN(at) || nowMs - at >= STEAM_QUEST_ELIGIBILITY_RECHECK_MS;
	}
	function shouldFetchSteamQuestEligibility(quest, options = {}) {
		if (quest.status === "complete" || !quest.href || quest.href.length === 0 || isChooseYourOwnGameQuest(quest) || quest.eligibility === "eligible") return false;
		if (quest.eligibility === "unknown") return true;
		if (quest.isFree !== false) return true;
		return options.force === true || isSteamQuestEligibilityCheckStale(quest, options.nowMs);
	}
	function requiresSteamQuestEligibilityFetch(state, options = {}) {
		return (state.steamQuests?.quests ?? []).some((quest) => shouldFetchSteamQuestEligibility(quest, options));
	}
	function scrapeSteamPlayEligibilityFromDocument(document_, options = {}) {
		if ((options.personalHours ?? 0) > 0) return "eligible";
		if (options.href && isChooseYourOwnGameQuest({
			name: "",
			href: options.href
		})) return "eligible";
		const body = pageText(document_);
		if (/completed this quest/i.test(body) || document_.querySelector(".btn-start-quest, a[href^=\"steam://\"]")) return "eligible";
		if ([...document_.querySelectorAll("a, button")].some((element) => /^Launch Game$/i.test(controlLabel(element)))) return "eligible";
		const progress = document_.querySelector(":scope .progress-steam-quest [aria-valuenow]");
		const played = Number(progress?.getAttribute("aria-valuenow") ?? "");
		if (Number.isFinite(played) && played > 0) return "eligible";
		return hasSteamLibrarySyncControl(document_) || hasSteamOwnershipDenialText(document_) ? "ineligible" : "unknown";
	}
	function hasSteamPlayEligibilitySignal(document_) {
		if (document_.querySelector(".btn-check-owned-games, .btn-start-quest, .alert-steam, a[href^='steam://']")) return true;
		return [...document_.querySelectorAll("a, button")].map((element) => controlLabel(element)).some((label) => /^(Check Game|Visit Steam|Sync Games|Launch Game)$/i.test(label)) || /completed this quest/i.test(pageText(document_));
	}
	async function waitForSteamQuestDetailDocument(timeoutMs = 12e3) {
		if (hasSteamPlayEligibilitySignal(document)) return;
		await new Promise((resolve) => {
			let isSettled = false;
			const observer = new MutationObserver(() => {
				if (hasSteamPlayEligibilitySignal(document)) finish();
			});
			const timer = setTimeout(finish, timeoutMs);
			function finish() {
				if (isSettled) return;
				isSettled = true;
				observer.disconnect();
				clearTimeout(timer);
				resolve();
			}
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		});
	}
	function applySteamQuestsFromDocument(next, document_) {
		const scraped = scrapeSteamQuestRowsFromDocument(document_);
		if (scraped.length === 0) return;
		const quests = mergeSteamQuestRows(scraped, next.steamQuests?.quests);
		next.steamQuests = {
			scrapedAt: new Date().toISOString(),
			quests
		};
		const cap = steamQuestsCapFromRows(quests);
		if (cap) next.caps.steamQuests = cap;
	}
	function applySteamQuestDetailFromDocument(next, document_, pagePath) {
		const quests = [...next.steamQuests?.quests ?? []];
		if (quests.length === 0) return;
		const index = quests.findIndex((quest) => quest.href && pagePath.includes(quest.href));
		if (index === -1) return;
		const current = quests[index];
		if (!current) return;
		const isQuestComplete = /completed this quest/i.test(pageText(document_));
		const scrapedEligibility = scrapeSteamPlayEligibilityFromDocument(document_, current.href ? { href: current.href } : {});
		let eligibility = scrapedEligibility;
		if (isQuestComplete) eligibility = "eligible";
		else if (scrapedEligibility === "unknown") eligibility = current.eligibility;
		const steamAppId = scrapeSteamAppIdFromDocument(document_) ?? current.steamAppId;
		const updated = {
			...current,
			eligibility,
			status: isQuestComplete ? "complete" : current.status
		};
		if (isQuestComplete || scrapedEligibility !== "unknown") updated.eligibilityCheckedAt = new Date().toISOString();
		else if (current.eligibilityCheckedAt !== void 0) updated.eligibilityCheckedAt = current.eligibilityCheckedAt;
		if (steamAppId !== void 0) updated.steamAppId = steamAppId;
		quests[index] = updated;
		next.steamQuests = {
			scrapedAt: new Date().toISOString(),
			quests
		};
		const cap = steamQuestsCapFromRows(quests);
		if (cap) next.caps.steamQuests = cap;
	}
	function canEarnCommunityEventArp(event) {
		return event?.playEligibility !== "ineligible";
	}
	function scrapeLiveCommunityEventBanner(document_) {
		const bannerLink = document_.querySelector(":scope a.community-event-banner") ?? document_.querySelector(":scope .community-event-banner a[href*='/steam/community-event/']") ?? [...document_.querySelectorAll(":scope a[href*='/steam/community-event/']")].find((link) => /LIVE/i.test(link.textContent));
		if (!bannerLink?.href) return;
		const path = firstNonEmpty(bannerLink.pathname, bannerLink.getAttribute("href") ?? void 0);
		if (!path.includes("/steam/community-event/")) return;
		const title = bannerLink.textContent.replaceAll(/\s+/g, " ").trim();
		const result = { url: path };
		if (title) result.title = title;
		return result;
	}
	function communityEventSlug(url) {
		try {
			const parts = new URL(url, "https://na.alienwarearena.com").pathname.split("/").filter(Boolean);
			const index = parts.indexOf("community-event");
			return index === -1 ? void 0 : parts[index + 1];
		} catch {
			return;
		}
	}
	function isSameCommunityEvent(left, right) {
		if (!left) return false;
		const leftSlug = communityEventSlug(left.url);
		const rightSlug = communityEventSlug(right.url);
		if (leftSlug !== void 0 && rightSlug !== void 0) return leftSlug === rightSlug;
		return left.url === right.url;
	}
	function isCommunityEventProgressReset(scraped, previous) {
		if (scraped.communityHoursCap !== void 0 && previous.communityHoursCap !== void 0 && scraped.communityHoursCap !== previous.communityHoursCap) return true;
		return scraped.communityHours !== void 0 && previous.communityHours !== void 0 && scraped.communityHours + 1 < previous.communityHours && scraped.communityHours < previous.communityHours * .5;
	}
	function adoptLiveCommunityEventBanner(previous, banner) {
		if (previous && isSameCommunityEvent(previous, banner)) return {
			...previous,
			isLive: true,
			url: banner.url,
			...banner.title && previous.title === void 0 && { title: banner.title }
		};
		return {
			scrapedAt: new Date().toISOString(),
			url: banner.url,
			isLive: true,
			personalHours: 0,
			milestones: [],
			pendingArp: 0,
			awardedArp: 0,
			...banner.title && { title: banner.title }
		};
	}
	function isCommunityGateMet(milestone, communityHours) {
		if (milestone.isCommunityUnlocked) return true;
		const required = milestone.communityHoursRequired;
		return required !== void 0 && communityHours !== void 0 && communityHours >= required;
	}
	function applyCommunityHoursUnlocks(milestones, communityHours) {
		if (communityHours === void 0) return milestones;
		return milestones.map((milestone) => {
			const required = milestone.communityHoursRequired;
			if (required === void 0) return milestone;
			if (communityHours >= required) return milestone.isCommunityUnlocked ? milestone : {
				...milestone,
				isCommunityUnlocked: true
			};
			return milestone.isCommunityUnlocked ? {
				...milestone,
				isCommunityUnlocked: false
			} : milestone;
		});
	}
	function milestoneSortKey(milestone) {
		return milestone.communityHoursRequired ?? milestone.index;
	}
	function applySequentialCommunityAwards(milestones) {
		let lastAwardedKey = Number.NEGATIVE_INFINITY;
		for (const milestone of milestones) {
			if (!milestone.isAwarded) continue;
			const key = milestoneSortKey(milestone);
			if (key > lastAwardedKey) lastAwardedKey = key;
		}
		if (lastAwardedKey === Number.NEGATIVE_INFINITY) return milestones;
		return milestones.map((milestone) => {
			return milestone.isAwarded || milestoneSortKey(milestone) >= lastAwardedKey ? milestone : {
				...milestone,
				isAwarded: true,
				isCommunityUnlocked: true
			};
		});
	}
	function personalHoursFromMilestones(milestones, scrapedHours) {
		if (scrapedHours > 0) return scrapedHours;
		let hours = 0;
		for (const milestone of milestones) if (milestone.isAwarded && milestone.personalHoursRequired > hours) hours = milestone.personalHoursRequired;
		return hours;
	}
	function revokeAwardsExceedingPersonalHours(milestones, personalHours) {
		return milestones.map((milestone) => {
			if (!milestone.isAwarded || milestone.arpReward <= 0 || isPersonalHoursMet(milestone, personalHours)) return milestone;
			return {
				...milestone,
				isAwarded: false
			};
		});
	}
	function personalHoursCapFromUnlockedUnawarded(milestones, communityHours) {
		let minRequired;
		for (const milestone of milestones) {
			if (milestone.isAwarded || milestone.arpReward <= 0 || milestone.personalHoursRequired <= 0 || !isCommunityGateMet(milestone, communityHours)) continue;
			minRequired = minRequired === void 0 ? milestone.personalHoursRequired : Math.min(minRequired, milestone.personalHoursRequired);
		}
		return minRequired === void 0 ? void 0 : Math.max(0, minRequired - 1);
	}
	function resolvePersonalHoursAfterMerge(milestones, personalHours, communityHours) {
		let hours = personalHours;
		const cap = personalHoursCapFromUnlockedUnawarded(milestones, communityHours);
		if (cap !== void 0 && hours > cap) hours = cap;
		return {
			milestones: revokeAwardsExceedingPersonalHours(milestones, hours),
			personalHours: hours
		};
	}
	function isPersonalHoursMet(milestone, personalHours) {
		return milestone.personalHoursRequired <= personalHours;
	}
	function isCommunityEventNonArpMilestone(milestone) {
		if (milestone.arpReward > 0) return false;
		const label = milestone.rewardLabel.trim();
		if (!label) return false;
		return isNonArpRewardLabel(label) || /\bFragments?\b/i.test(label);
	}
	function isCommunityEventMilestonePending(milestone, personalHours, communityHours) {
		return !milestone.isAwarded && milestone.arpReward > 0 && (isPersonalHoursMet(milestone, personalHours) || isCommunityGateMet(milestone, communityHours));
	}
	function isCommunityEventNonArpMilestonePending(milestone, personalHours, communityHours) {
		return !milestone.isAwarded && isCommunityEventNonArpMilestone(milestone) && (isPersonalHoursMet(milestone, personalHours) || isCommunityGateMet(milestone, communityHours));
	}
	function computePendingCommunityEventArp(personalHours, milestones, communityHours) {
		return milestones.filter((milestone) => isCommunityEventMilestonePending(milestone, personalHours, communityHours)).reduce((sum, milestone) => sum + milestone.arpReward, 0);
	}
	function breakDownCommunityEventPending(event) {
		let imminentArp = 0;
		let waitingCommunityArp = 0;
		let waitingPersonalArp = 0;
		let pendingCount = 0;
		let pendingNonArpCount = 0;
		const waitingPersonalNonArpLabels = [];
		for (const milestone of event.milestones) {
			if (isCommunityEventNonArpMilestonePending(milestone, event.personalHours, event.communityHours)) {
				pendingNonArpCount += 1;
				const isPersonalMet = isPersonalHoursMet(milestone, event.personalHours);
				const isCommunityMet = isCommunityGateMet(milestone, event.communityHours);
				if (!isPersonalMet && isCommunityMet) waitingPersonalNonArpLabels.push(milestone.rewardLabel.trim());
			}
			if (!isCommunityEventMilestonePending(milestone, event.personalHours, event.communityHours)) continue;
			pendingCount += 1;
			const isPersonalMet = isPersonalHoursMet(milestone, event.personalHours);
			if (isPersonalMet && isCommunityGateMet(milestone, event.communityHours)) imminentArp += milestone.arpReward;
			else if (isPersonalMet) waitingCommunityArp += milestone.arpReward;
			else waitingPersonalArp += milestone.arpReward;
		}
		return {
			imminentArp,
			waitingCommunityArp,
			waitingPersonalArp,
			pendingCount,
			pendingNonArpCount,
			waitingPersonalNonArpLabels
		};
	}
	function formatCommunityEventArp(baseArp, allArpPct = 0) {
		return allArpPct > 0 ? `~${Math.round(baseArp * (1 + allArpPct))} ARP` : `${baseArp} ARP`;
	}
	function describeWaitingPersonalArp(event, waitingPersonalArp, allArpPct) {
		const unmet = event.milestones.filter((milestone) => !milestone.isAwarded && milestone.arpReward > 0 && isCommunityGateMet(milestone, event.communityHours) && !isPersonalHoursMet(milestone, event.personalHours));
		let needHours = 0;
		for (const milestone of unmet) if (milestone.personalHoursRequired > needHours) needHours = milestone.personalHoursRequired;
		const moreHours = Math.max(0, needHours - event.personalHours);
		const head = formatCommunityEventArp(waitingPersonalArp, allArpPct);
		return moreHours <= 0 || needHours <= 0 ? `${head} unlocked — not awarded yet` : `${head} unlocked — play ${moreHours}h more (${event.personalHours}h / ${needHours}h)`;
	}
	function communityEventPersonalNeedMs(event) {
		return communityEventPersonalNeedMsFor(event, (milestone) => milestone.arpReward > 0);
	}
	function communityEventNonArpPersonalNeedMs(event) {
		return communityEventPersonalNeedMsFor(event, isCommunityEventNonArpMilestone);
	}
	function communityEventPersonalNeedMsFor(event, isRelevant) {
		let needHours = 0;
		for (const milestone of event.milestones) {
			if (milestone.isAwarded || !isRelevant(milestone) || isPersonalHoursMet(milestone, event.personalHours)) continue;
			if (milestone.personalHoursRequired > needHours) needHours = milestone.personalHoursRequired;
		}
		return Math.max(0, needHours - event.personalHours) * MS_PER_HOUR;
	}
	function communityEventPlayStartByMs(event, nowMs = Date.now()) {
		let earliest;
		for (const milestone of event.milestones) {
			if (milestone.isAwarded || milestone.arpReward <= 0 || isPersonalHoursMet(milestone, event.personalHours) || isCommunityGateMet(milestone, event.communityHours)) continue;
			const target = milestone.communityHoursRequired;
			if (target === void 0) continue;
			const eta = estimateCommunityUnlockAt(event, target, nowMs);
			if (eta === void 0) continue;
			const needMs = Math.max(0, milestone.personalHoursRequired - event.personalHours) * MS_PER_HOUR;
			const startBy = eta.etaMs - needMs;
			earliest = earliest === void 0 ? startBy : Math.min(earliest, startBy);
		}
		return earliest;
	}
	function communityEventMilestoneClaimAtMs(event, milestone, waitMs, nowMs) {
		if (milestone.isAwarded || milestone.arpReward <= 0) return;
		const isPersonalMet = isPersonalHoursMet(milestone, event.personalHours);
		const isCommunityMet = isCommunityGateMet(milestone, event.communityHours);
		if (isPersonalMet && isCommunityMet) return;
		const needPlayMs = isPersonalMet ? 0 : Math.max(0, milestone.personalHoursRequired - event.personalHours) * MS_PER_HOUR;
		if (isCommunityMet) return waitMs + needPlayMs;
		const target = milestone.communityHoursRequired;
		if (target === void 0) return;
		const eta = estimateCommunityUnlockAt(event, target, nowMs);
		if (eta === void 0) return;
		return Math.max(waitMs + needPlayMs, eta.etaMs);
	}
	function communityEventClaimableArpInWearWindow(event, waitMs = 0, horizonMs = MS_PER_DAY, nowMs = Date.now()) {
		if (!event.isLive || !canEarnCommunityEventArp(event)) return 0;
		let arp = 0;
		for (const milestone of event.milestones) {
			const claimAt = communityEventMilestoneClaimAtMs(event, milestone, waitMs, nowMs);
			if (claimAt !== void 0 && claimAt >= waitMs && claimAt <= waitMs + horizonMs) arp += milestone.arpReward;
		}
		return arp;
	}
	function resolveCommunityEventPlayPlan(event, options) {
		const nowMs = options.nowMs ?? Date.now();
		const arpNeedPlayMs = communityEventPersonalNeedMs(event);
		const nonArpNeedPlayMs = communityEventNonArpPersonalNeedMs(event);
		const needPlayMs = Math.max(arpNeedPlayMs, nonArpNeedPlayMs);
		const startByMs = communityEventPlayStartByMs(event, nowMs);
		const nextCommunityEtaMs = estimateNextCommunityUnlock(event, nowMs)?.etaMs;
		const shouldHoldPlayForAllArp = arpNeedPlayMs > 0 && options.hasAllArpInventory && !options.hasAllArpEquipped;
		return {
			needPlayMs,
			...startByMs !== void 0 && { startByMs },
			...nextCommunityEtaMs !== void 0 && { nextCommunityEtaMs },
			shouldHoldPlayForAllArp
		};
	}
	function describeWaitingPersonalNonArp(event, labels) {
		const unmet = event.milestones.filter((milestone) => isCommunityEventNonArpMilestonePending(milestone, event.personalHours, event.communityHours) && isCommunityGateMet(milestone, event.communityHours) && !isPersonalHoursMet(milestone, event.personalHours));
		let needHours = 0;
		for (const milestone of unmet) if (milestone.personalHoursRequired > needHours) needHours = milestone.personalHoursRequired;
		const moreHours = Math.max(0, needHours - event.personalHours);
		const [onlyLabel] = labels;
		const reward = onlyLabel && labels.length === 1 ? onlyLabel : `${String(labels.length)} non-ARP rewards`;
		return moreHours <= 0 || needHours <= 0 ? `${reward} unlocked — not awarded yet` : `${reward} — play ${String(moreHours)}h more (${String(event.personalHours)}h / ${String(needHours)}h)`;
	}
	function describeCommunityEventPendingParts(event, allArpPct = 0) {
		const { imminentArp, waitingCommunityArp, waitingPersonalArp, pendingNonArpCount, waitingPersonalNonArpLabels } = breakDownCommunityEventPending(event);
		const nextLocked = nextLockedCommunityArpMilestone(event);
		if (nextLocked === void 0 && imminentArp <= 0 && waitingCommunityArp <= 0 && waitingPersonalArp <= 0 && pendingNonArpCount <= 0) return { text: "no unawarded rewards remaining" };
		const parts = [];
		let later;
		if (waitingPersonalArp > 0) parts.push(describeWaitingPersonalArp(event, waitingPersonalArp, allArpPct));
		if (waitingPersonalNonArpLabels.length > 0) parts.push(describeWaitingPersonalNonArp(event, waitingPersonalNonArpLabels));
		const lockedArp = waitingCommunityArp > 0 ? waitingCommunityArp : nextLocked?.arpReward ?? 0;
		if (lockedArp > 0) {
			const waiting = describeWaitingCommunityArp(event, lockedArp, allArpPct);
			parts.push(waiting.text);
			later = waiting.later;
		}
		if (imminentArp > 0) parts.push(`${formatCommunityEventArp(imminentArp, allArpPct)} unlocked — not awarded yet`);
		if (parts.length === 0 && pendingNonArpCount > 0) return { text: pendingNonArpCount === 1 ? "1 non-ARP reward still pending" : `${String(pendingNonArpCount)} non-ARP rewards still pending` };
		if (parts.length === 0) return { text: "no unawarded rewards remaining" };
		return later ? {
			text: parts.join("; "),
			later
		} : { text: parts.join("; ") };
	}
	function markCommunityEventEnded(event) {
		return {
			scrapedAt: event.scrapedAt,
			url: event.url,
			isLive: false,
			personalHours: event.personalHours,
			milestones: event.milestones,
			pendingArp: 0,
			awardedArp: event.awardedArp,
			...event.title !== void 0 && { title: event.title },
			...event.receivedArpFromLog !== void 0 && { receivedArpFromLog: event.receivedArpFromLog }
		};
	}
	function shouldSkipCommunityHoursSample(options) {
		const { source, gapMs, hours, lastHours } = options;
		if (source === "remote") return gapMs < COMMUNITY_HOURS_REMOTE_SAMPLE_MIN_MS;
		return gapMs < COMMUNITY_SAMPLE_VISIT_MIN_GAP_MS && hours === lastHours;
	}
	function appendCommunityHoursSample(samples, hours, atIso = new Date().toISOString(), source = "visit") {
		const atMs = Date.parse(atIso);
		if (!Number.isFinite(hours) || hours < 0 || Number.isNaN(atMs)) return samples;
		const next = [...samples];
		const last = next.at(-1);
		if (last) {
			if (hours + 1 < last.hours) return [{
				at: atIso,
				hours
			}];
			const lastMs = Date.parse(last.at);
			if (Number.isFinite(lastMs) && shouldSkipCommunityHoursSample({
				source,
				gapMs: atMs - lastMs,
				hours,
				lastHours: last.hours
			})) return next;
		}
		next.push({
			at: atIso,
			hours
		});
		return next.length > COMMUNITY_SAMPLE_MAX ? next.slice(-96) : next;
	}
	function isSparseCommunityEventScrape(scraped, previous) {
		return scraped.isLive && previous?.isLive === true && previous.milestones.length > 0 && scraped.milestones.length === 0 && isSameCommunityEvent(previous, scraped);
	}
	function mergeCommunityEventScrape(scraped, previous, options = {}) {
		return previous && isSparseCommunityEventScrape(scraped, previous) ? previous : mergeLiveCommunityEventScrape(scraped, previous, options);
	}
	function mergeLiveCommunityEventScrape(scraped, previous, options = {}) {
		if (!scraped.isLive) return markCommunityEventEnded(previous && isSameCommunityEvent(previous, scraped) ? {
			...previous,
			...scraped,
			isLive: false,
			pendingArp: 0
		} : scraped);
		const source = options.source ?? "visit";
		const sameEvent = previous && isSameCommunityEvent(previous, scraped) && !isCommunityEventProgressReset(scraped, previous);
		const hasAsceHistory = Boolean(sameEvent) && previous?.communityHoursSource === "asce";
		let samples = sameEvent ? [...previous.communityHoursSamples ?? []] : [];
		if (!hasAsceHistory && scraped.communityHours !== void 0) samples = appendCommunityHoursSample(samples, scraped.communityHours, scraped.scrapedAt, source);
		const merged = { ...scraped };
		if (samples.length > 0) merged.communityHoursSamples = samples;
		if (hasAsceHistory) merged.communityHoursSource = "asce";
		return carryForwardCommunityEventFields(merged, previous, Boolean(sameEvent));
	}
	function milestoneMergeKey(milestone) {
		return milestone.communityHoursRequired === void 0 ? `i:${milestone.index}` : `h:${milestone.communityHoursRequired}`;
	}
	function isNonArpRewardLabel(label) {
		const trimmed = label?.trim() ?? "";
		if (!trimmed) return false;
		if (/\bARP\b/i.test(trimmed) || /\bFragments?\b/i.test(trimmed)) return false;
		return true;
	}
	function preferCommunityEventMilestone(scraped, previous) {
		if (!previous) return scraped;
		const isScrapedIsNonArp = scraped.arpReward <= 0 && isNonArpRewardLabel(scraped.rewardLabel);
		let arpReward = previous.arpReward;
		if (scraped.arpReward > 0) arpReward = scraped.arpReward;
		else if (isScrapedIsNonArp) arpReward = 0;
		const next = {
			...previous,
			...scraped,
			arpReward,
			isAwarded: isCommunityEventNonArpMilestone(scraped) || scraped.arpReward > 0 ? scraped.isAwarded : previous.isAwarded,
			isCommunityUnlocked: scraped.isCommunityUnlocked
		};
		if (!isScrapedIsNonArp && scraped.arpReward <= 0 && previous.arpReward > 0) next.rewardLabel = previous.rewardLabel;
		if (scraped.communityHoursRequired === void 0 && previous.communityHoursRequired !== void 0) next.communityHoursRequired = previous.communityHoursRequired;
		if (scraped.personalHoursRequired <= 0 && previous.personalHoursRequired > 0) next.personalHoursRequired = previous.personalHoursRequired;
		return next;
	}
	function mergeCommunityEventMilestones(scraped, previous) {
		if (!previous || previous.length === 0) return scraped;
		const merged = new Map();
		const previousByIndex = new Map();
		for (const milestone of previous) {
			merged.set(milestoneMergeKey(milestone), milestone);
			previousByIndex.set(milestone.index, milestone);
		}
		for (const milestone of scraped) {
			const key = milestoneMergeKey(milestone);
			const previousMatch = merged.get(key) ?? (milestone.communityHoursRequired === void 0 ? previousByIndex.get(milestone.index) : void 0);
			if (previousMatch) merged.delete(milestoneMergeKey(previousMatch));
			const next = preferCommunityEventMilestone(milestone, previousMatch);
			merged.set(milestoneMergeKey(next), next);
		}
		return merged.values().toArray().toSorted((left, right) => (left.communityHoursRequired ?? left.index) - (right.communityHoursRequired ?? right.index));
	}
	function inferPersonalHoursRequired(existing) {
		const known = existing.filter((milestone) => milestone.arpReward > 0 && milestone.personalHoursRequired > 0).map((milestone) => milestone.personalHoursRequired);
		return known.length === 0 ? 1 : Math.max(...known);
	}
	function splitMilestonesByHours(existing) {
		const byHours = new Map();
		const withoutHours = [];
		for (const milestone of existing) {
			const hours = milestone.communityHoursRequired;
			if (hours === void 0) withoutHours.push(milestone);
			else byHours.set(hours, milestone);
		}
		return {
			byHours,
			withoutHours
		};
	}
	function nextMilestoneIndex(existing) {
		let nextIndex = 1;
		for (const milestone of existing) if (milestone.index >= nextIndex) nextIndex = milestone.index + 1;
		return nextIndex;
	}
	function patchMilestoneFromGate(current, gate) {
		const isUnlocking = gate.unlocked && !current.isCommunityUnlocked;
		const isFillingArp = current.arpReward <= 0 && gate.arpReward > 0 && !isNonArpRewardLabel(current.rewardLabel);
		if (!isUnlocking && !isFillingArp) return current;
		return {
			...current,
			...isUnlocking && { isCommunityUnlocked: true },
			...isFillingArp && {
				arpReward: gate.arpReward,
				rewardLabel: gate.label
			}
		};
	}
	function upsertCommunityEventMilestoneGates(existing, gates) {
		if (gates.length === 0) return existing;
		const { byHours, withoutHours } = splitMilestonesByHours(existing);
		const inferredPersonal = inferPersonalHoursRequired(existing);
		let nextIndex = nextMilestoneIndex(existing);
		for (const gate of gates) {
			const current = byHours.get(gate.hours);
			if (current) {
				byHours.set(gate.hours, patchMilestoneFromGate(current, gate));
				continue;
			}
			byHours.set(gate.hours, {
				index: nextIndex,
				personalHoursRequired: inferredPersonal,
				communityHoursRequired: gate.hours,
				arpReward: gate.arpReward,
				rewardLabel: gate.label,
				isCommunityUnlocked: gate.unlocked,
				isAwarded: false
			});
			nextIndex += 1;
		}
		return [...withoutHours, ...byHours.values()].toSorted((left, right) => (left.communityHoursRequired ?? left.index) - (right.communityHoursRequired ?? right.index));
	}
	function carryForwardCommunityEventFields(merged, previous, isSameEvent) {
		const next = { ...merged };
		if (previous && isSameEvent && merged.personalHours <= 0 && previous.personalHours > 0) next.personalHours = previous.personalHours;
		if (isSameEvent && previous) {
			const mergedMilestones = applySequentialCommunityAwards(applyCommunityHoursUnlocks(mergeCommunityEventMilestones(next.milestones, previous.milestones), next.communityHours));
			const resolved = resolvePersonalHoursAfterMerge(mergedMilestones, personalHoursFromMilestones(mergedMilestones, next.personalHours), next.communityHours);
			next.milestones = resolved.milestones;
			next.personalHours = resolved.personalHours;
			next.pendingArp = computePendingCommunityEventArp(next.personalHours, next.milestones, next.communityHours);
			next.awardedArp = computeAwardedCommunityEventArp(next.milestones);
		}
		if (next.personalHours > 0 || isSameEvent && previous?.playEligibility === "eligible" && merged.playEligibility !== "ineligible") next.playEligibility = "eligible";
		if (isSameEvent && previous?.communityHoursSource === "asce" && previous.communityHours !== void 0 && (next.communityHours === void 0 || next.communityHours < previous.communityHours)) {
			next.communityHours = previous.communityHours;
			next.communityHoursSource = "asce";
		}
		if (next.steamAppId === void 0 && previous?.steamAppId !== void 0) next.steamAppId = previous.steamAppId;
		if (next.isFree === void 0 && previous?.isFree !== void 0) next.isFree = previous.isFree;
		return next;
	}
	function lockedCommunityArpMilestones(event) {
		return event.milestones.filter((milestone) => {
			return !milestone.isAwarded && milestone.arpReward > 0 && milestone.communityHoursRequired !== void 0 && !isCommunityGateMet(milestone, event.communityHours);
		}).toSorted((left, right) => (left.communityHoursRequired ?? Number.POSITIVE_INFINITY) - (right.communityHoursRequired ?? Number.POSITIVE_INFINITY));
	}
	function nextLockedCommunityArpMilestone(event) {
		return lockedCommunityArpMilestones(event)[0];
	}
	function waitingCommunityMilestones(event) {
		return lockedCommunityArpMilestones(event).filter((milestone) => isPersonalHoursMet(milestone, event.personalHours));
	}
	function nextCommunityUnlockTarget(event) {
		return nextLockedCommunityArpMilestone(event)?.communityHoursRequired;
	}
	function estimateCommunityUnlockAt(event, targetHours, nowMs = Date.now()) {
		const currentHours = event.communityHours;
		if (currentHours === void 0) return;
		const hoursRemaining = targetHours - currentHours;
		if (hoursRemaining <= 0) return {
			targetHours,
			hoursRemaining: 0,
			hoursPerDay: 0,
			etaMs: 0,
			sampleCount: event.communityHoursSamples?.length ?? 0
		};
		const samples = event.communityHoursSamples ?? [];
		const rate = estimateCommunityHoursPerMs(samples, nowMs);
		if (rate === void 0 || rate <= 0) return;
		const hoursPerDay = rate * 864e5;
		if (hoursPerDay > COMMUNITY_MAX_HOURS_PER_DAY) return;
		const end = samples.at(-1);
		const measuredRatio = end ? communityDayOverDayRatio(samples, end) : void 0;
		return {
			targetHours,
			hoursRemaining,
			hoursPerDay,
			etaMs: communityEtaMs(hoursRemaining, rate, measuredRatio === void 0 ? 1 : optimisticCommunityRatio(measuredRatio)),
			sampleCount: samples.length
		};
	}
	function estimateNextCommunityUnlock(event, nowMs = Date.now()) {
		const targetHours = nextCommunityUnlockTarget(event);
		return targetHours === void 0 ? void 0 : estimateCommunityUnlockAt(event, targetHours, nowMs);
	}
	function parseCommunitySampleMs(sample) {
		const ms = Date.parse(sample.at);
		return Number.isFinite(ms) ? ms : void 0;
	}
	function sampleAtOrBefore(samples, tMs) {
		let best;
		let bestMs = Number.NEGATIVE_INFINITY;
		for (const sample of samples) {
			const ms = parseCommunitySampleMs(sample);
			if (!(ms !== void 0 && ms <= tMs && ms >= bestMs)) continue;
			best = sample;
			bestMs = ms;
		}
		return best;
	}
	function communityHoursPerMsBetween(start, end) {
		const startMs = parseCommunitySampleMs(start);
		const endMs = parseCommunitySampleMs(end);
		if (startMs === void 0 || endMs === void 0 || endMs - startMs < 12e4) return;
		const deltaHours = end.hours - start.hours;
		return deltaHours <= 0 ? void 0 : deltaHours / (endMs - startMs);
	}
	function estimateCommunityHoursPerMs(samples, nowMs) {
		if (samples.length < 2) return;
		const end = samples.at(-1);
		if (!end) return;
		const endMs = parseCommunitySampleMs(end);
		if (endMs === void 0 || nowMs - endMs > 2592e5) return;
		const windowStart = sampleAtOrBefore(samples, endMs - COMMUNITY_RATE_WINDOW_MS);
		const fromWindow = windowStart ? communityHoursPerMsBetween(windowStart, end) : void 0;
		if (fromWindow !== void 0) return fromWindow;
		const first = samples.at(0);
		if (first && first !== end) {
			const fromHistory = communityHoursPerMsBetween(first, end);
			if (fromHistory !== void 0) {
				const startMs = parseCommunitySampleMs(first);
				if (startMs !== void 0 && endMs - startMs >= COMMUNITY_RATE_MIN_SPAN_MS) return fromHistory;
			}
		}
		const previous = samples.at(-2);
		return previous ? communityHoursPerMsBetween(previous, end) : void 0;
	}
	function communityDayOverDayRatio(samples, end) {
		const endMs = parseCommunitySampleMs(end);
		if (endMs === void 0) return;
		const mid = sampleAtOrBefore(samples, endMs - COMMUNITY_RATE_WINDOW_MS);
		const start = sampleAtOrBefore(samples, endMs - COMMUNITY_TREND_WINDOW_MS);
		if (!mid || !start || start === mid || mid === end) return;
		const midMs = parseCommunitySampleMs(mid);
		const startMs = parseCommunitySampleMs(start);
		if (midMs === void 0 || startMs === void 0 || endMs - midMs < COMMUNITY_TREND_HALF_MIN_MS || midMs - startMs < COMMUNITY_TREND_HALF_MIN_MS) return;
		const recent = communityHoursPerMsBetween(mid, end);
		const previous = communityHoursPerMsBetween(start, mid);
		if (recent === void 0 || previous === void 0 || previous <= 0) return;
		const ratio = recent / previous;
		return Number.isFinite(ratio) ? Math.min(COMMUNITY_RATIO_MAX, Math.max(COMMUNITY_RATIO_MIN, ratio)) : void 0;
	}
	function optimisticCommunityRatio(measured) {
		return measured >= 1 ? measured : 1 - (1 - measured) * COMMUNITY_DECAY_TRUST;
	}
	function communityEtaMs(remainingHours, ratePerMs, dailyRatio) {
		const linearMs = remainingHours / ratePerMs;
		if (Math.abs(dailyRatio - 1) < COMMUNITY_RATIO_FLAT_EPS) return linearMs;
		const ratePerDay = ratePerMs * 864e5;
		const lnRatio = Math.log(dailyRatio);
		const root = 1 + remainingHours * lnRatio / ratePerDay;
		if (root <= 0) return linearMs;
		const days = Math.log(root) / lnRatio;
		return !Number.isFinite(days) || days <= 0 ? linearMs : days * 864e5;
	}
	function formatCommunityEta(etaMs) {
		if (etaMs <= 0) return "now";
		const totalMinutes = Math.round(etaMs / 6e4);
		if (totalMinutes < 60) return `~${Math.max(1, totalMinutes)}m`;
		const totalHours = Math.round(etaMs / 36e5);
		if (totalHours < 48) return `~${totalHours}h`;
		return `~${(totalHours / 24).toFixed(1)}d`;
	}
	function describeWaitingCommunityProgress(event) {
		const eta = estimateNextCommunityUnlock(event);
		const target = eta?.targetHours ?? nextCommunityUnlockTarget(event);
		const parts = [];
		if (target !== void 0 && event.communityHours !== void 0) parts.push(`${Math.round(event.communityHours).toLocaleString()}/${target.toLocaleString()}h`);
		else if (event.communityHours !== void 0) parts.push(`${Math.round(event.communityHours).toLocaleString()}h`);
		if (eta) parts.push(`ETA ${formatCommunityEta(eta.etaMs)}`);
		return parts.join(" · ");
	}
	function describeWaitingCommunityArp(event, waitingCommunityArp, allArpPct = 0) {
		const locked = lockedCommunityArpMilestones(event);
		const next = locked[0];
		const progress = describeWaitingCommunityProgress(event);
		const nextArp = next?.arpReward ?? 0;
		const laterArp = locked.slice(1).reduce((sum, milestone) => sum + milestone.arpReward, 0);
		const head = formatCommunityEventArp(nextArp > 0 ? nextArp : waitingCommunityArp, allArpPct);
		const later = nextArp > 0 && laterArp > 0 ? `+${formatCommunityEventArp(laterArp, allArpPct)} later` : void 0;
		const text = progress ? `${head} · ${progress}` : `${head} on community unlock`;
		return later ? {
			text,
			later
		} : { text };
	}
	function describeWaitingCommunityArpLine(event, waitingCommunityArp, allArpPct = 0) {
		const { text, later } = describeWaitingCommunityArp(event, waitingCommunityArp, allArpPct);
		return later ? `${text} (${later})` : text;
	}
	function computeAwardedCommunityEventArp(milestones) {
		return milestones.filter((milestone) => milestone.isAwarded && milestone.arpReward > 0).reduce((sum, milestone) => sum + milestone.arpReward, 0);
	}
	function isCommunityEventRewardAction(action) {
		return /Steam Community Event Reward/i.test(action);
	}
	function sumCommunityEventRewardsFromArpLog(arpLog) {
		return arpLog ? arpLog.recent.filter((entry) => isCommunityEventRewardAction(entry.action)).reduce((sum, entry) => sum + entry.arp, 0) : 0;
	}
	function alignAwardsToReceivedLog(milestones, receivedArp) {
		let remaining = receivedArp;
		return milestones.map((milestone) => {
			if (!milestone.isAwarded || milestone.arpReward <= 0) return milestone;
			if (remaining >= milestone.arpReward) {
				remaining -= milestone.arpReward;
				return milestone;
			}
			return {
				...milestone,
				isAwarded: false
			};
		});
	}
	function reconcileCommunityEventWithArpLog(event, arpLog) {
		const receivedArpFromLog = sumCommunityEventRewardsFromArpLog(arpLog);
		let milestones = event.milestones.map((milestone) => ({
			...milestone,
			isCommunityUnlocked: milestone.isCommunityUnlocked || milestone.isAwarded
		})).toSorted((left, right) => left.index - right.index);
		if (receivedArpFromLog > 0) milestones = alignAwardsToReceivedLog(milestones, receivedArpFromLog);
		let resolved = resolvePersonalHoursAfterMerge(milestones, event.personalHours, event.communityHours);
		milestones = resolved.milestones.map((milestone) => ({ ...milestone }));
		const personalHours = resolved.personalHours;
		let remainingReceived = receivedArpFromLog;
		for (const milestone of milestones) if (milestone.isAwarded && milestone.arpReward > 0) remainingReceived = Math.max(0, remainingReceived - milestone.arpReward);
		for (const milestone of milestones) {
			if (milestone.isAwarded || milestone.arpReward <= 0 || !isPersonalHoursMet(milestone, personalHours) || !isCommunityGateMet(milestone, event.communityHours) || remainingReceived < milestone.arpReward) continue;
			milestone.isAwarded = true;
			remainingReceived -= milestone.arpReward;
		}
		resolved = resolvePersonalHoursAfterMerge(applySequentialCommunityAwards(milestones), personalHours, event.communityHours);
		const next = {
			...event,
			personalHours: resolved.personalHours,
			milestones: resolved.milestones,
			pendingArp: computePendingCommunityEventArp(resolved.personalHours, resolved.milestones, event.communityHours),
			awardedArp: computeAwardedCommunityEventArp(resolved.milestones)
		};
		if (receivedArpFromLog > 0) next.receivedArpFromLog = receivedArpFromLog;
		return next;
	}
	function parseLabeledHours(text, label) {
		const marker = `${label}: `;
		const start = text.indexOf(marker);
		if (start === -1) return;
		const slice = text.slice(start + marker.length);
		const match = /^([\d.]+)/.exec(slice);
		return match?.[1] ? Number(match[1]) : void 0;
	}
	function parseLeadingCount(text, unit) {
		const unitIndex = text.indexOf(` ${unit}`);
		if (unitIndex === -1) return;
		const token = text.slice(0, unitIndex).trim().split(" ").pop();
		const value = token ? Number(token) : NaN;
		return Number.isFinite(value) ? value : void 0;
	}
	function hasLabeledRowCheck(scope) {
		return Boolean(scope.querySelector(CHECK_ICON_SELECTOR)) || /[✓✔]/.test(scope.textContent);
	}
	function hasLabeledRowLock(scope) {
		const text = scope.textContent;
		return Boolean(scope.querySelector(LOCK_ICON_SELECTOR)) || text.includes("🔒") || text.includes("🔏");
	}
	function isLabeledRowComplete(cell, label) {
		const needle = `${label}:`;
		const other = label === "Personal" ? "Community:" : "Personal:";
		const row = [...cell.querySelectorAll("p, div, li, span, tr, td")].find((node) => {
			const text = node.textContent;
			return text.includes(needle) && !text.includes(other);
		});
		if (!row || hasLabeledRowLock(row)) return false;
		return hasLabeledRowCheck(row);
	}
	function milestoneCellText(cell) {
		const parts = [cell.textContent];
		const sibling = cell.nextElementSibling;
		if (sibling && !sibling.classList.contains("carousel-cell")) parts.push(sibling.textContent);
		return parts.join(" ").replaceAll(/\s+/g, " ").trim();
	}
	function parseMilestoneCell(cell) {
		const text = milestoneCellText(cell);
		const milestoneMarker = text.indexOf("Milestone ");
		if (milestoneMarker === -1) return;
		const index = Number(text.slice(milestoneMarker + 10).split(" ", 1)[0]);
		if (!Number.isFinite(index)) return;
		const personalHoursRequired = parseLabeledHours(text, "Personal") ?? index;
		const communityHours = parseLabeledHours(text, "Community");
		const rawHeading = firstNonEmpty(cell.querySelector(":scope h3")?.textContent.trim(), cell.querySelector(":scope img[alt]")?.getAttribute("alt")?.trim());
		let arpReward = 0;
		let fragmentCount;
		if (!isNonArpRewardLabel(rawHeading)) {
			arpReward = parseLeadingCount(rawHeading, "ARP") ?? parseLeadingCount(text, "ARP") ?? 0;
			fragmentCount = parseLeadingCount(rawHeading, "Fragment") ?? parseLeadingCount(text, "Fragment");
		}
		const heading = firstNonEmpty(rawHeading, arpReward > 0 ? `${arpReward} ARP` : "Reward");
		const milestone = {
			index,
			personalHoursRequired,
			arpReward,
			rewardLabel: heading,
			isCommunityUnlocked: /Community Unlocked/i.test(text) || isLabeledRowComplete(cell, "Community"),
			isAwarded: /\bAwarded\b/i.test(text) && !/\bNot\s+Awarded\b/i.test(text)
		};
		if (communityHours !== void 0) milestone.communityHoursRequired = communityHours;
		if (fragmentCount !== void 0 && arpReward <= 0) milestone.rewardLabel = `${fragmentCount} Fragments`;
		return milestone;
	}
	function parseCommunityEventPersonalHours(document_) {
		const hoursFromDom = document_.querySelector("#personal-hours")?.textContent.trim();
		if (hoursFromDom && /\d/.test(hoursFromDom)) {
			const fromDom = Number(hoursFromDom);
			if (Number.isFinite(fromDom)) return fromDom;
		}
		const body = pageText(document_);
		const hoursFromText = /Your Total Hours:\s*([\d.]+)/i.exec(body)?.[1];
		if (hoursFromText) {
			const fromText = Number(hoursFromText);
			if (Number.isFinite(fromText)) return fromText;
		}
		const scriptSource = [...document_.querySelectorAll("script:not([src])")].map((script) => script.textContent).join("\n");
		const minutesMatch = /personalPlaytime\s*=\s*(\d+)/i.exec(scriptSource) ?? /personalPlaytime\s*=\s*(\d+)/i.exec(body);
		return minutesMatch?.[1] ? Math.floor(Number(minutesMatch[1]) / 60) : 0;
	}
	function isAsciiWhitespace(char) {
		return " 	\n\r\f\v".includes(char);
	}
	function trailingNumberToken(value) {
		let end = value.length;
		while (end > 0 && isAsciiWhitespace(value[end - 1] ?? "")) end -= 1;
		let start = end;
		while (start > 0) {
			const char = value[start - 1] ?? "";
			if (char === "," || char >= "0" && char <= "9") {
				start -= 1;
				continue;
			}
			break;
		}
		return start === end ? void 0 : value.slice(start, end);
	}
	function leadingNumberToken(value) {
		let start = 0;
		while (start < value.length && isAsciiWhitespace(value[start] ?? "")) start += 1;
		let end = start;
		while (end < value.length) {
			const char = value[end] ?? "";
			if (char === "," || char >= "0" && char <= "9") {
				end += 1;
				continue;
			}
			break;
		}
		return start === end ? void 0 : value.slice(start, end);
	}
	function parseHoursOfCap(text) {
		const hourIndex = text.toLowerCase().indexOf("hour");
		if (hourIndex === -1) return;
		const beforeHour = text.slice(0, hourIndex);
		let leftRaw;
		let rightRaw;
		const ofIndex = beforeHour.toLowerCase().lastIndexOf(" of ");
		if (ofIndex === -1) {
			const slashIndex = beforeHour.lastIndexOf("/");
			if (slashIndex === -1) return;
			leftRaw = beforeHour.slice(0, slashIndex);
			rightRaw = beforeHour.slice(slashIndex + 1);
		} else {
			leftRaw = beforeHour.slice(0, ofIndex);
			rightRaw = beforeHour.slice(ofIndex + 4);
		}
		const leftToken = trailingNumberToken(leftRaw);
		const rightToken = leadingNumberToken(rightRaw);
		if (!leftToken || !rightToken) return;
		const hours = Number(leftToken.replaceAll(",", ""));
		const cap = Number(rightToken.replaceAll(",", ""));
		return !Number.isFinite(hours) || !Number.isFinite(cap) || hours < 0 || cap <= 0 ? void 0 : {
			hours,
			cap
		};
	}
	function parseCommunityEventProgress(document_) {
		const candidates = [...document_.querySelectorAll("b, strong, .progress, .event-progress")].map((node) => node.textContent.trim());
		candidates.push(pageText(document_));
		for (const text of candidates) {
			const parsed = parseHoursOfCap(text);
			if (!parsed) continue;
			return {
				communityHours: parsed.hours,
				communityHoursCap: parsed.cap
			};
		}
		return {};
	}
	function parseCommunityEventTitleFromDocumentTitle(documentTitle) {
		const prefixMatch = /Steam Community Event\s*[-–]\s*/i.exec(documentTitle);
		if (!prefixMatch) return;
		let title = documentTitle.slice(prefixMatch.index + prefixMatch[0].length).trim();
		const pipeIndex = title.lastIndexOf("|");
		if (pipeIndex !== -1) {
			if (title.slice(pipeIndex + 1).trim().toLowerCase() === "alienware arena") title = title.slice(0, pipeIndex).trim();
		}
		return title.length > 0 ? title : void 0;
	}
	function parseCommunityEventTitle(document_) {
		const fromDocumentTitle = parseCommunityEventTitleFromDocumentTitle(document_.title.replaceAll(/\s+/g, " ").trim());
		if (fromDocumentTitle) return fromDocumentTitle;
		const fromEventLabel = document_.querySelector(".event-title-date, :scope .community-event-view .event-name")?.textContent.replaceAll(/\s+/g, " ").trim();
		return fromEventLabel && !isCommunityEventLiveDateBar(fromEventLabel) ? fromEventLabel : void 0;
	}
	function isCommunityEventLiveDateBar(text) {
		const normalized = text.replaceAll(/\s+/g, " ").trim();
		return /\bLIVE\b/i.test(normalized) && (/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i.test(normalized) || /\bLIVE\s*\|/i.test(normalized));
	}
	function readCommunityEventLiveBadge(document_) {
		if (document_.querySelector(".event-closed")) return false;
		if (document_.querySelector(".live-text")) return true;
		return isCommunityEventLiveDateBar(document_.querySelector(".event-title-date, .live-container")?.textContent.replaceAll(/\s+/g, " ").trim() ?? "") || void 0;
	}
	function scrapeCommunityEventFromDocument(document_, url) {
		const personalHours = parseCommunityEventPersonalHours(document_);
		const isLive = readCommunityEventLiveBadge(document_) !== false;
		const milestones = [];
		let personalHoursFloor = Number.isFinite(personalHours) ? personalHours : 0;
		for (const cell of document_.querySelectorAll(".carousel-cell")) {
			const milestone = parseMilestoneCell(cell);
			if (!milestone) continue;
			milestones.push(milestone);
			if (isLabeledRowComplete(cell, "Personal") && milestone.personalHoursRequired > personalHoursFloor) personalHoursFloor = milestone.personalHoursRequired;
		}
		milestones.sort((left, right) => left.index - right.index);
		const awardedMilestones = applySequentialCommunityAwards(milestones);
		const titleMatch = parseCommunityEventTitle(document_);
		const progress = parseCommunityEventProgress(document_);
		const resolved = resolvePersonalHoursAfterMerge(awardedMilestones, personalHoursFromMilestones(awardedMilestones, personalHoursFloor), progress.communityHours);
		const playEligibility = scrapeSteamPlayEligibilityFromDocument(document_, { personalHours: resolved.personalHours });
		const steamAppId = scrapeSteamAppIdFromDocument(document_);
		const state = {
			scrapedAt: new Date().toISOString(),
			url,
			isLive,
			personalHours: resolved.personalHours,
			milestones: resolved.milestones,
			pendingArp: computePendingCommunityEventArp(resolved.personalHours, resolved.milestones, progress.communityHours),
			awardedArp: computeAwardedCommunityEventArp(resolved.milestones),
			playEligibility
		};
		if (steamAppId !== void 0) state.steamAppId = steamAppId;
		if (titleMatch) state.title = titleMatch;
		if (progress.communityHours !== void 0) state.communityHours = progress.communityHours;
		if (progress.communityHoursCap !== void 0) state.communityHoursCap = progress.communityHoursCap;
		return state;
	}
	function isCommunityEventDocumentReady(document_) {
		if (!document_.querySelector(".carousel-cell")) return false;
		const hours = document_.querySelector("#personal-hours")?.textContent.trim();
		if (hours && /\d/.test(hours)) return true;
		const scripts = [...document_.querySelectorAll("script:not([src])")].map((script) => script.textContent).join("\n");
		return /personalPlaytime\s*=\s*\d+/i.test(scripts);
	}
	function communityEventSignature(document_) {
		if (!isCommunityEventDocumentReady(document_)) return "";
		const event = scrapeCommunityEventFromDocument(document_, typeof location === "undefined" ? "/steam/community-event" : location.pathname);
		return [
			event.personalHours,
			event.communityHours ?? "",
			event.pendingArp,
			event.awardedArp,
			event.milestones.map((milestone) => `${milestone.index}:${milestone.isAwarded ? 1 : 0}:${milestone.isCommunityUnlocked ? 1 : 0}:${milestone.arpReward}`).join(",")
		].join("|");
	}
	async function waitForCommunityEventDocument(timeoutMs = 12e3) {
		if (isCommunityEventDocumentReady(document)) return;
		await new Promise((resolve) => {
			let isSettled = false;
			const observer = new MutationObserver(() => {
				if (isCommunityEventDocumentReady(document)) finish();
			});
			const timer = setTimeout(finish, timeoutMs);
			function finish() {
				if (isSettled) return;
				isSettled = true;
				observer.disconnect();
				clearTimeout(timer);
				resolve();
			}
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true,
				characterData: true
			});
		});
	}
	function dailyQuestStatusFromText(text) {
		const trimmed = text.trim();
		if (/^complete$/i.test(trimmed)) return "complete";
		return /^incomplete$/i.test(trimmed) ? "incomplete" : void 0;
	}
	function dailyQuestKind(name, href = "") {
		return /weekend/i.test(`${name} ${href}`) ? "weekend" : "daily";
	}
	function pathnameFromHref(href) {
		if (!href) return;
		try {
			return new URL(href, "https://na.alienwarearena.com").pathname;
		} catch {
			return href.startsWith("/") ? href : void 0;
		}
	}
	function questNameFromRow(row) {
		const name = ([...row.querySelectorAll("a")].find((link) => {
			const href = link.getAttribute("href") ?? "";
			return /\/quests\//i.test(href) && !/\/steam\/quests\//i.test(href);
		})?.textContent ?? row.querySelector("a")?.textContent ?? [...row.querySelectorAll("td")].find((cell) => {
			const text = cell.textContent.replaceAll(/\s+/g, " ").trim();
			return text.length > 0 && !dailyQuestStatusFromText(text);
		})?.textContent)?.replaceAll(/\s+/g, " ").trim();
		return !name || HEADER_NAME.test(name) ? void 0 : name;
	}
	function statusTextFromRow(row) {
		return [...row.querySelectorAll("td, th, span, div")].find((cell) => dailyQuestStatusFromText(cell.textContent))?.textContent.trim() ?? "";
	}
	function buildDailyQuestRow(row, statusText) {
		const name = questNameFromRow(row);
		const status = dailyQuestStatusFromText(statusText);
		if (!name || !status) return;
		const href = pathnameFromHref(row.querySelector("a")?.getAttribute("href") ?? void 0);
		const parsed = {
			name,
			status,
			kind: dailyQuestKind(name, href)
		};
		if (href) parsed.href = href;
		return parsed;
	}
	function parseDailyQuestRowFromStatusCell(statusCell) {
		const row = statusCell.closest("tr") ?? statusCell.parentElement;
		return row ? buildDailyQuestRow(row, statusCell.textContent.trim()) : void 0;
	}
	function parseDailyQuestRowFromTableRow(row) {
		return buildDailyQuestRow(row, statusTextFromRow(row));
	}
	function scrapeDailyQuestRowsFromDocument(document_) {
		const card = findActivityCard(document_, /^Daily Quests$/i);
		if (!card) return [];
		const fromStatusIds = [];
		for (const selector of DAILY_QUEST_STATUS_SELECTORS) fromStatusIds.push(...[...card.querySelectorAll(selector)].map((cell) => parseDailyQuestRowFromStatusCell(cell)).filter((row) => row !== void 0));
		if (fromStatusIds.length > 0) return fromStatusIds;
		const tableRows = [...card.querySelectorAll("tr")].map((row) => parseDailyQuestRowFromTableRow(row)).filter((row) => row !== void 0);
		return tableRows.length > 0 ? tableRows : [...card.querySelectorAll("li")].map((row) => parseDailyQuestRowFromTableRow(row)).filter((row) => row !== void 0);
	}
	function dailyQuestsCapFromRows(quests) {
		if (quests.length === 0) return;
		return remainingDailyQuestRowsFromList(quests).length > 0 ? "available" : "capped";
	}
	function remainingDailyQuestRowsFromList(quests) {
		return quests.filter((quest) => quest.status === "incomplete");
	}
	function remainingDailyQuestRows(siteState) {
		return remainingDailyQuestRowsFromList(siteState.dailyQuests?.quests ?? []);
	}
	function applyDailyQuestsFromDocument(next, document_) {
		const scraped = scrapeDailyQuestRowsFromDocument(document_);
		if (scraped.length === 0) return;
		next.dailyQuests = {
			scrapedAt: new Date().toISOString(),
			quests: scraped
		};
		const cap = dailyQuestsCapFromRows(scraped);
		if (cap) next.caps.dailyQuests = cap;
	}
	function readTimeOnSiteCap(body) {
		const tosBlock = /Time on Site[\s\S]{0,200}?Max ARP per day:\s*(\d+)[\s\S]{0,80}?Earned ARP:\s*(\d+)/i.exec(body);
		if (!tosBlock?.[1] || !tosBlock[2]) return;
		const capArp = Number(tosBlock[1]);
		const earnedArp = Number(tosBlock[2]);
		if (!Number.isFinite(capArp) || !Number.isFinite(earnedArp)) return;
		if (earnedArp >= BASE_ACTIVITY.timeOnSiteBasePerDay) return "capped";
		return earnedArp >= capArp ? "capped" : "available";
	}
	function parseTwitchArpStatus(document_) {
		const status = document_.querySelector("#control-center__twitch-arp-status")?.textContent.trim() ?? "";
		const incompleteArp = /^Incomplete:\s*(\d+)\s*ARP/i.exec(status);
		if (incompleteArp?.[1] !== void 0) return {
			cap: "available",
			earnedArp: Number(incompleteArp[1])
		};
		if (/^Incomplete\b/i.test(status)) return { cap: "available" };
		const completeArp = /^Complete:\s*(\d+)\s*ARP/i.exec(status);
		if (completeArp?.[1] !== void 0) return {
			cap: "capped",
			earnedArp: Number(completeArp[1])
		};
		return /^Complete\b/i.test(status) ? { cap: "capped" } : {};
	}
	function readWatchTwitchCapFromDocument(document_) {
		const fromStatus = parseTwitchArpStatus(document_).cap;
		if (fromStatus) return fromStatus;
		const card = findActivityCard(document_, /^Watch Twitch$/i);
		if (card && /Incomplete/i.test(card.textContent)) return "available";
		const maxReached = document_.querySelector("#control-center__twitch-max-reached");
		return maxReached && !isElementVisiblyHidden(maxReached) && /Max Cap Reached/i.test(maxReached.textContent) ? "capped" : readWatchTwitchCap(pageText(document_));
	}
	function readWatchTwitchCap(body) {
		if (/Watch Twitch[\s\S]{0,400}?Incomplete:\s*\d+\s*ARP/i.test(body) || /Watch Twitch[\s\S]{0,400}?\bIncomplete\b/i.test(body)) return "available";
		if (/Watch Twitch[\s\S]{0,240}Max Cap Reached/i.test(body) && !/twitch-max-reached[^>]*display:\s*none/i.test(body)) return "capped";
		return /Watch Twitch[\s\S]{0,80}\bComplete\b/i.test(body) ? "capped" : void 0;
	}
	function parseDailyArpTwitchData(document_) {
		const scripts = [...document_.querySelectorAll("script:not([src])")].map((script) => script.textContent).join("\n");
		const assignment = /dailyArpData\s*=\s*(\{[\s\S]*?\});/.exec(scripts)?.[1];
		if (!assignment) return;
		let parsed;
		try {
			parsed = JSON.parse(assignment);
		} catch {
			return;
		}
		if (!parsed || typeof parsed !== "object" || !("twitchData" in parsed)) return;
		const twitch = parsed.twitchData;
		if (!twitch || typeof twitch !== "object") return;
		const data = twitch;
		const totalPoints = Number(data.totalPoints);
		if (!Number.isFinite(totalPoints)) return;
		const timeWatched = Number(data.timeWatched);
		const bonusPoints = Number(data.bonusPoints);
		return {
			totalPoints,
			timeWatched: Number.isFinite(timeWatched) ? timeWatched : 0,
			bonusPoints: Number.isFinite(bonusPoints) ? bonusPoints : 0,
			isUnderCap: isTwitchUnderCapFromData(data)
		};
	}
	function isTwitchUnderCapFromData(data) {
		return typeof data.underCap === "boolean" ? data.underCap : typeof data.isUnderCap !== "boolean" || data.isUnderCap;
	}
	function parseTwitchDailyCapArp(document_) {
		const body = pageText(document_);
		for (const pattern of [
			/only earn up to\s+(\d+)\s*ARP from Twitch/i,
			/Earn up to\s+(\d+)\s*ARP per day by watching participating Twitch/i,
			/watching Twitch[\s\S]{0,160}?earn up to\s+(\d+)\s*ARP every day/i,
			/Watch Twitch[\s\S]{0,240}?Max ARP per day:\s*(\d+)/i
		]) {
			const match = pattern.exec(body);
			if (!match?.[1]) continue;
			const value = Number(match[1]);
			if (value > 0) return value;
		}
	}
	function scrapeWatchTwitchProgressFromDocument(document_, previous) {
		const twitchData = parseDailyArpTwitchData(document_);
		const capFromPage = parseTwitchDailyCapArp(document_);
		const status = parseTwitchArpStatus(document_);
		if (!twitchData && capFromPage === void 0 && status.earnedArp === void 0 && status.cap === void 0) return previous;
		const capArp = capFromPage ?? previous?.capArp ?? BASE_ACTIVITY.watchTwitchBasePerDay;
		let isUnderCap;
		if (status.cap === "capped") isUnderCap = false;
		else if (status.cap === "available") isUnderCap = true;
		else if (twitchData) isUnderCap = twitchData.isUnderCap;
		else isUnderCap = previous?.isUnderCap ?? true;
		const parsedArp = status.earnedArp ?? twitchData?.totalPoints ?? previous?.baseArp ?? 0;
		const baseArp = isUnderCap ? parsedArp : Math.max(parsedArp, capArp);
		const remainingArp = isUnderCap ? Math.max(0, capArp - baseArp) : 0;
		return {
			scrapedAt: new Date().toISOString(),
			baseArp,
			bonusArp: twitchData?.bonusPoints ?? previous?.bonusArp ?? 0,
			timeWatched: twitchData?.timeWatched ?? previous?.timeWatched ?? 0,
			isUnderCap,
			capArp,
			remainingMs: remainingArp * TWITCH_MS_PER_ARP
		};
	}
	function twitchWatchRemainingMs(state, twitchFlat = 0, now = new Date()) {
		const progress = state?.watchTwitch;
		const baseCap = progress?.capArp ?? BASE_ACTIVITY.watchTwitchBasePerDay;
		const isFreshProgress = progress !== void 0 && utcDateString$1(new Date(progress.scrapedAt)) === utcDateString$1(now);
		if (state?.caps.watchTwitch === "capped" || isFreshProgress && !progress.isUnderCap) return 0;
		const earned = isFreshProgress ? progress.baseArp : 0;
		return Math.max(0, baseCap + twitchFlat - earned) * TWITCH_MS_PER_ARP;
	}
	function readQuestStatusesFromCard(card) {
		const statuses = [...card.querySelectorAll("td, th, span, div, li")].map((element) => element.textContent.trim()).filter((text) => /^(Incomplete|Complete)$/i.test(text));
		if (statuses.some((status) => /^Incomplete$/i.test(status))) return "available";
		if (statuses.some((status) => /^Complete$/i.test(status))) return "capped";
		const text = card.textContent;
		if (/Incomplete/i.test(text)) return "available";
		return /\bComplete\b/i.test(text) ? "capped" : void 0;
	}
	function readSteamQuestsCap(body) {
		const steamSection = /Steam Quests([\s\S]{0,8000}?)(?=Watch Twitch|Discord Poll|Battle Pass|Time on Site|$)/i.exec(body);
		if (!steamSection?.[1]) return;
		const section = steamSection[1];
		if (/Incomplete/i.test(section)) return "available";
		return /\bComplete\b/i.test(section) ? "capped" : void 0;
	}
	function readCapFromCardOrText(document_, cardTitle, textFallback) {
		const card = findActivityCard(document_, cardTitle);
		return card ? readQuestStatusesFromCard(card) ?? textFallback(pageText(document_)) : textFallback(pageText(document_));
	}
	function readSteamQuestsCapFromDocument(document_) {
		return steamQuestsCapFromRows(scrapeSteamQuestRowsFromDocument(document_)) ?? readCapFromCardOrText(document_, /^Steam Quests$/i, readSteamQuestsCap);
	}
	function readDailyQuestsCap(body) {
		const section = /Daily Quests([\s\S]{0,1200}?)(?=Steam Quests|Watch Twitch|OLD SCHOOL|Community Event|$)/i.exec(body);
		if (!section?.[1]) return;
		if (/Incomplete/i.test(section[1])) return "available";
		return /\bComplete\b/i.test(section[1]) ? "capped" : void 0;
	}
	function readDailyQuestsCapFromDocument(document_) {
		return dailyQuestsCapFromRows(scrapeDailyQuestRowsFromDocument(document_)) ?? readCapFromCardOrText(document_, /^Daily Quests$/i, readDailyQuestsCap);
	}
	function readDailyCalendarCap(body) {
		if (/Daily Login Calendar[\s\S]{0,120}Claimed/i.test(body)) return "capped";
		if (/Daily Login Calendar[\s\S]{0,120}\bClaim\b/i.test(body)) return "available";
		if (!/Today'?s Reward|28-Day Daily Login Rewards/i.test(body)) return;
		if (/Today'?s Reward[\s\S]{0,240}Claimed/i.test(body)) return "capped";
		if (/Today'?s Reward[\s\S]{0,240}\bClaim\b/i.test(body)) return "available";
		return "capped";
	}
	function readDailyCalendarCapFromDocument(document_) {
		const fromText = readDailyCalendarCap(pageText(document_));
		if (fromText) return fromText;
		const card = findActivityCard(document_, /^(Today'?s Reward|28-Day Daily Login Rewards|Daily Login)/i);
		if (!card) return;
		const claimControl = [...card.querySelectorAll("button, a")].find((element) => /^claim$/i.test(element.textContent.trim()));
		if (!claimControl) return "capped";
		if (claimControl instanceof HTMLButtonElement && claimControl.disabled) return "capped";
		return claimControl.getAttribute("aria-disabled") === "true" ? "capped" : "available";
	}
	function isDiscordPollEntry(entry) {
		return /Discord Poll/i.test(entry.action);
	}
	function isUtcMidnightDailyEntry(entry) {
		return /Daily Login (?:Calendar|Streak)/i.test(entry.action);
	}
	function isLatePreviousPollStamp(recent, index, pollStartDate) {
		if (recent[index]?.date !== pollStartDate) return false;
		let isSawPreviousDay = false;
		for (let cursor = index + 1; cursor < recent.length; cursor += 1) {
			const row = recent[cursor];
			if (!row?.date) continue;
			if (row.date < pollStartDate) {
				isSawPreviousDay = true;
				break;
			}
			if (row.date === pollStartDate && !isUtcMidnightDailyEntry(row)) return false;
		}
		return isSawPreviousDay;
	}
	function previousDiscordPollStartDate(pollStart) {
		return utcDateString$1(lastDiscordPollPostAt(new Date(pollStart.getTime() - 1)));
	}
	function hasVotedCurrentDiscordPoll(arpLog, now = new Date()) {
		if (!arpLog || arpLog.recent.length === 0) return false;
		const pollStart = lastDiscordPollPostAt(now);
		const pollStartDate = utcDateString$1(pollStart);
		const previousPollStartDate = previousDiscordPollStartDate(pollStart);
		const recent = arpLog.recent;
		const hasVotedPreviousCycle = recent.some((entry) => isDiscordPollEntry(entry) && entry.date !== void 0 && entry.date >= previousPollStartDate && entry.date < pollStartDate);
		return recent.some((entry, index) => {
			if (!isDiscordPollEntry(entry) || entry.date === void 0 || entry.date < pollStartDate) return false;
			if (entry.date > pollStartDate) return true;
			return hasVotedPreviousCycle || !isLatePreviousPollStamp(recent, index, pollStartDate);
		});
	}
	function applyArpLogActivityCaps(caps, arpLog, now = new Date()) {
		if (!arpLog || arpLog.recent.length === 0) return caps;
		const today = utcDateString$1(now);
		const next = { ...caps };
		if (arpLog.recent.filter((entry) => entry.date === today).some((entry) => /Daily Login Calendar/i.test(entry.action))) next.dailyCalendar = "capped";
		next.discordPoll = hasVotedCurrentDiscordPoll(arpLog, now) ? "capped" : "available";
		return next;
	}
	function scrapeControlCenterCapsFromDocument(document_) {
		const body = pageText(document_);
		const caps = {};
		const timeOnSite = readTimeOnSiteCap(body);
		if (timeOnSite) caps.timeOnSite = timeOnSite;
		const watchTwitch = readWatchTwitchCapFromDocument(document_);
		if (watchTwitch) caps.watchTwitch = watchTwitch;
		const steamQuests = readSteamQuestsCapFromDocument(document_);
		if (steamQuests) caps.steamQuests = steamQuests;
		const dailyCalendar = readDailyCalendarCapFromDocument(document_);
		if (dailyCalendar) caps.dailyCalendar = dailyCalendar;
		const dailyQuests = readDailyQuestsCapFromDocument(document_);
		if (dailyQuests) caps.dailyQuests = dailyQuests;
		caps.steamCommunityEvent = scrapeLiveCommunityEventBanner(document_) ? "available" : "capped";
		return caps;
	}
	function scrapeControlCenterCaps() {
		return scrapeControlCenterCapsFromDocument(document);
	}
	function isControlCenterDocumentReady(document_) {
		return Boolean(document_.querySelector(CONTROL_CENTER_WIDGET));
	}
	function isControlCenterTwitchDataReady(document_) {
		const status = document_.querySelector("#control-center__twitch-arp-status")?.textContent.trim();
		return Boolean(status) || document_ !== document && parseDailyArpTwitchData(document_) !== void 0;
	}
	function isControlCenterActivityReady(document_) {
		return isControlCenterDocumentReady(document_) && isControlCenterTwitchDataReady(document_);
	}
	function controlCenterActivitySignature(document_) {
		const caps = scrapeControlCenterCapsFromDocument(document_);
		const twitch = scrapeWatchTwitchProgressFromDocument(document_);
		return [
			caps.watchTwitch,
			caps.steamQuests,
			caps.timeOnSite,
			caps.dailyCalendar,
			caps.dailyQuests,
			twitch?.baseArp,
			twitch?.isUnderCap,
			twitch?.timeWatched,
			twitch?.bonusArp
		].join(":");
	}
	async function waitForControlCenterDocument(timeoutMs = 12e3) {
		if (isControlCenterActivityReady(document)) return;
		await new Promise((resolve) => {
			let isSettled = false;
			const observer = new MutationObserver(() => {
				if (isControlCenterActivityReady(document)) finish();
			});
			const timer = setTimeout(finish, timeoutMs);
			function finish() {
				if (isSettled) return;
				isSettled = true;
				observer.disconnect();
				clearTimeout(timer);
				resolve();
			}
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		});
	}
	function isListPriceVaultClaim(game) {
		return game.isAuction !== true;
	}
	function isVaultTierMet(game, userTier) {
		return userTier === void 0 || game.minTier === void 0 || userTier >= game.minTier;
	}
	function vaultPayArp(price, discountPct = 0) {
		return Math.ceil(price * (1 - Math.min(1, Math.max(0, discountPct))) - 1e-9);
	}
	function vaultGamePayArp(game, discountPct = 0) {
		return vaultPayArp(game.price, discountPct);
	}
	function canAffordVaultPrice(redeemableArp, payArp) {
		return redeemableArp === void 0 || redeemableArp >= payArp;
	}
	function isPostedListPriceVaultGame(game) {
		return game.inStock && isListPriceVaultClaim(game);
	}
	function isAffordableVaultOffer(game, state, discountPct = 0, availableArp = state.arpLog?.redeemableArp) {
		return game.isClaimed !== true && isPostedListPriceVaultGame(game) && isVaultTierMet(game, state.userArpTier) && canAffordVaultPrice(availableArp, vaultGamePayArp(game, discountPct));
	}
	function hasUsedMonthlyVaultClaim(state) {
		return state.gameVaultClaimedThisCycle === true || state.gameVault.some((game) => game.isClaimed === true);
	}
	function isGameVaultClaimedThisCycle(previous, options) {
		return options.isMonthlyClaimUsed || options.isScrapedClaimed || (!options.isLiveDocument || !options.hasClaimAction) && previous === true;
	}
	function isLiveVaultDocument(document_) {
		return Boolean(document_.defaultView);
	}
	function hasPostedListPriceVaultGames(state) {
		return state.gameVault.some((game) => isPostedListPriceVaultGame(game));
	}
	function canAffordAnyVaultOffer(state, discountPct = 0, availableArp = state.arpLog?.redeemableArp) {
		return !hasUsedMonthlyVaultClaim(state) && state.gameVault.some((game) => isAffordableVaultOffer(game, state, discountPct, availableArp));
	}
	function isVaultItemPurchasable(game, state, now = Date.now()) {
		if (game.isClaimed === true || !isListPriceVaultClaim(game) || !game.inStock) return false;
		if (game.purchasable === true) return true;
		const opensAt = gameVaultOpensAtMs(state);
		return opensAt !== void 0 && opensAt <= now;
	}
	function isClaimableVaultGame(game, state, discountPct = 0, now = Date.now()) {
		return isVaultItemPurchasable(game, state, now) && isAffordableVaultOffer(game, state, discountPct);
	}
	function isVaultStockForUser(game, state, now = Date.now()) {
		return isVaultItemPurchasable(game, state, now) && isVaultTierMet(game, state.userArpTier);
	}
	function isGameVaultStockOpen(state, now = Date.now()) {
		return !hasUsedMonthlyVaultClaim(state) && state.gameVault.some((game) => isVaultStockForUser(game, state, now));
	}
	function isGameVaultDiscountWindow(state, now = Date.now()) {
		if (hasUsedMonthlyVaultClaim(state)) return false;
		if (isGameVaultStockOpen(state, now)) return true;
		const opensAt = gameVaultOpensAtMs(state);
		return (opensAt === void 0 || opensAt <= now) && state.gameVault.some((game) => isPostedListPriceVaultGame(game) && isVaultTierMet(game, state.userArpTier));
	}
	function isGameVaultCurrentlyOpen(state, discountPct = 0, now = Date.now()) {
		return !hasUsedMonthlyVaultClaim(state) && state.gameVault.some((game) => isClaimableVaultGame(game, state, discountPct, now));
	}
	function gameVaultCycleId(state) {
		if (state.gameVaultOpensAt) return state.gameVaultOpensAt;
		return isGameVaultStockOpen(state) ? "open" : void 0;
	}
	function gameVaultOpensAtMs(state) {
		const opensAt = parseTimestamp$1(state.gameVaultOpensAt);
		return Number.isFinite(opensAt) ? opensAt : void 0;
	}
	function willMissDiscountEquipBeforeOpen(lockUntilMs, state, now = Date.now()) {
		const opensAt = gameVaultOpensAtMs(state);
		return opensAt !== void 0 && opensAt > now && lockUntilMs + 18e5 > opensAt;
	}
	function gameVaultCatalogPrice(state, discountPct = 0, now = Date.now()) {
		return state.gameVault.find((game) => isClaimableVaultGame(game, state, discountPct, now))?.price ?? 0;
	}
	function scrapeGameVaultTimerMsFromDocument(document_) {
		const timer = document_.querySelector("#game-vault-timer");
		const ms = parseTimestamp$1((timer?.dataset.unlockDate ?? timer?.dataset.endDate ?? timer?.dataset.lockDate ?? timer?.dataset.closeDate)?.trim());
		return Number.isFinite(ms) ? ms : void 0;
	}
	function isGameVaultMonthlyClaimUsedFromDocument(document_) {
		return MONTHLY_VAULT_CLAIM_USED_RE.test(pageText(document_));
	}
	function isVaultCardClaimedByUser(item) {
		return VAULT_CLAIMED_BADGE_RE.test(item.textContent.replaceAll(/\s+/g, " "));
	}
	function vaultCardName(item) {
		return firstNonEmpty(item.dataset.productName?.trim(), item.querySelector(".product-name, .gv-product-name, h3, h4")?.textContent.trim(), item.getAttribute("title") ?? void 0, "Game Vault item");
	}
	function vaultCardPrice(item) {
		const fromData = Number(item.dataset.productPrice);
		if (Number.isFinite(fromData) && fromData > 0) return fromData;
		const match = /(\d{1,7})\s*ARP/i.exec(item.textContent.replaceAll(/\s+/g, " "));
		if (!match?.[1]) return;
		const price = Number(match[1].replaceAll(",", ""));
		return Number.isFinite(price) && price > 0 ? price : void 0;
	}
	function parseVaultProductCard(item) {
		const price = vaultCardPrice(item);
		if (price === void 0) return;
		const isAuction = item.dataset.isBlindAuction === "true" || item.classList.contains("auction-game");
		const isInStock = item.dataset.productInStock !== "false";
		const isDisabled = item.dataset.productDisabled === "true";
		const minTierRaw = item.dataset.arpTier;
		const minTier = minTierRaw === void 0 ? void 0 : Number(minTierRaw);
		const isClaimed = isVaultCardClaimedByUser(item);
		const nextItem = {
			name: vaultCardName(item),
			price,
			inStock: isInStock && !isAuction,
			purchasable: isInStock && !isDisabled && !isAuction && !isClaimed,
			isAuction
		};
		if (minTier !== void 0 && Number.isFinite(minTier)) nextItem.minTier = minTier;
		if (isClaimed) nextItem.isClaimed = true;
		return nextItem;
	}
	function scrapeGameVaultFromDocument(document_) {
		const items = document_.querySelectorAll(VAULT_CARD_SELECTORS);
		const result = [];
		const seen = new Set();
		for (const item of items) {
			const nextItem = parseVaultProductCard(item);
			if (!nextItem) continue;
			const id = item.dataset.productId ?? `${nextItem.price}:${nextItem.name}`;
			if (seen.has(id)) continue;
			seen.add(id);
			result.push(nextItem);
		}
		return result;
	}
	function hasVaultClaimActionFromDocument(document_) {
		const cards = document_.querySelectorAll(VAULT_CARD_SELECTORS);
		if (cards.length > 0) return [...cards].some((item) => {
			const text = item.textContent.replaceAll(/\s+/g, " ");
			return VAULT_CLAIM_ACTION_RE.test(text) && !VAULT_CLAIMED_BADGE_RE.test(text);
		});
		const text = pageText(document_).replaceAll(/\s+/g, " ");
		return VAULT_CLAIM_ACTION_RE.test(text) && !VAULT_CLAIMED_BADGE_RE.test(text);
	}
	function isGameVaultDocumentReady(document_) {
		return isGameVaultMonthlyClaimUsedFromDocument(document_) || hasVaultClaimActionFromDocument(document_) || scrapeGameVaultFromDocument(document_).some((game) => game.isClaimed === true);
	}
	async function waitForGameVaultDocument(timeoutMs = 12e3) {
		if (isGameVaultDocumentReady(document)) return;
		await new Promise((resolve) => {
			let isSettled = false;
			const observer = new MutationObserver(() => {
				if (isGameVaultDocumentReady(document)) finish();
			});
			const timer = setTimeout(finish, timeoutMs);
			function finish() {
				if (isSettled) return;
				isSettled = true;
				observer.disconnect();
				clearTimeout(timer);
				resolve();
			}
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		});
	}
	function scrapeUserArpTierFromDocument(document_) {
		return readPageArpTier(document_);
	}
	function applyGameVaultSchedule(next, timerMs, isOpen, now) {
		if (isOpen) {
			const existingOpen = parseTimestamp$1(next.gameVaultOpensAt);
			if (!Number.isFinite(existingOpen) || existingOpen > now) next.gameVaultOpensAt = new Date(now).toISOString();
			return;
		}
		if (timerMs !== void 0 && timerMs > now) {
			next.gameVaultOpensAt = new Date(timerMs).toISOString();
			return;
		}
		if (next.gameVault.some((game) => isPostedListPriceVaultGame(game))) {
			const existingOpen = parseTimestamp$1(next.gameVaultOpensAt);
			if (!Number.isFinite(existingOpen) || existingOpen > now) next.gameVaultOpensAt = new Date(now).toISOString();
			return;
		}
		delete next.gameVaultOpensAt;
	}
	function applyGameVaultDocument(next, document_) {
		const tier = scrapeUserArpTierFromDocument(document_);
		if (tier !== void 0) next.userArpTier = tier;
		applyRedeemableArpFromDocument(next, document_);
		const vault = scrapeGameVaultFromDocument(document_);
		const timerMs = scrapeGameVaultTimerMsFromDocument(document_);
		const isMonthlyClaimUsed = isGameVaultMonthlyClaimUsedFromDocument(document_);
		if (!(isMonthlyClaimUsed || vault.length > 0 || timerMs !== void 0)) return;
		if (vault.length > 0) next.gameVault = vault;
		next.gameVaultClaimedThisCycle = isGameVaultClaimedThisCycle(next.gameVaultClaimedThisCycle, {
			isMonthlyClaimUsed,
			isScrapedClaimed: vault.some((game) => game.isClaimed === true),
			isLiveDocument: isLiveVaultDocument(document_),
			hasClaimAction: hasVaultClaimActionFromDocument(document_)
		});
		applyGameVaultSchedule(next, timerMs, vault.some((game) => isVaultStockForUser(game, next)), Date.now());
	}
	function isListPriceFragment(offer) {
		return offer.isAuction !== true;
	}
	function isPostedListPriceFragment(offer) {
		return offer.inStock && isListPriceFragment(offer);
	}
	function isExpiringFragmentOffer(offer, now = Date.now()) {
		if (!isPostedListPriceFragment(offer) || offer.isClaimed === true || !offer.endsAt) return false;
		const endsAt = Date.parse(offer.endsAt);
		return Number.isFinite(endsAt) && endsAt > now;
	}
	function fragmentOfferEndsAtMs(offer) {
		if (!offer.endsAt) return;
		const endsAt = Date.parse(offer.endsAt);
		return Number.isFinite(endsAt) ? endsAt : void 0;
	}
	function isAffordableFragmentOffer(offer, state, discountPct = 0, availableArp = state.arpLog?.redeemableArp) {
		return isPostedListPriceFragment(offer) && canAffordVaultPrice(availableArp, vaultPayArp(offer.price, discountPct));
	}
	function expiringFragmentOffers(state, now = Date.now()) {
		return (state.marketplaceFragments ?? []).filter((offer) => isExpiringFragmentOffer(offer, now));
	}
	function primaryExpiringFragmentOffer(state, options = {}) {
		const discountPct = options.discountPct ?? 0;
		const availableArp = options.availableArp ?? state.arpLog?.redeemableArp;
		const now = options.now ?? Date.now();
		const shouldSkip = options.shouldSkip;
		return expiringFragmentOffers(state, now).filter((offer) => isAffordableFragmentOffer(offer, state, discountPct, availableArp)).filter((offer) => !shouldSkip?.(offer)).toSorted((left, right) => {
			const leftEnd = fragmentOfferEndsAtMs(left) ?? Number.POSITIVE_INFINITY;
			const rightEnd = fragmentOfferEndsAtMs(right) ?? Number.POSITIVE_INFINITY;
			if (leftEnd !== rightEnd) return leftEnd - rightEnd;
			return right.price - left.price;
		})[0];
	}
	function fragmentCardName(item) {
		const named = item.querySelector(".product-name, h3, h4, .marketplace-product-name");
		return firstNonEmpty(item.dataset.productName?.trim(), named?.textContent.trim(), item.getAttribute("title") ?? void 0, "Marketplace item");
	}
	function fragmentCardPrice(item) {
		const fromData = Number(item.dataset.productPrice);
		if (Number.isFinite(fromData) && fromData >= 0) return fromData;
		const match = /(\d{1,7})\s*ARP/i.exec(item.textContent.replaceAll(/\s+/g, " "));
		if (!match?.[1]) return;
		const price = Number(match[1].replaceAll(",", ""));
		return Number.isFinite(price) && price >= 0 ? price : void 0;
	}
	function parseMarketplaceTimerEndDate(raw) {
		const trimmed = raw?.trim();
		if (!trimmed) return;
		const withT = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
		const ms = parseTimestamp$1(/Z$|[+-]\d{2}:?\d{2}$/.test(withT) ? withT : `${withT}Z`);
		return Number.isFinite(ms) ? new Date(ms).toISOString() : void 0;
	}
	function fragmentTimerEndAt(item) {
		return parseMarketplaceTimerEndDate(item.querySelector(".marketplace-product-timer[data-timer-end-date], [data-timer-end-date]")?.dataset.timerEndDate);
	}
	function parseFragmentProductCard(item) {
		const price = fragmentCardPrice(item);
		if (price === void 0) return;
		const text = item.textContent.replaceAll(/\s+/g, " ");
		const isAuction = item.dataset.isBlindAuction === "true" || item.classList.contains("auction-game");
		const isInStock = item.dataset.productInStock !== "false" && !OUT_OF_STOCK_RE.test(text);
		const isDisabled = item.dataset.productDisabled === "true";
		const isClaimed = item.dataset.productPurchased === "true" || CLAIMED_RE.test(text);
		const endsAt = fragmentTimerEndAt(item);
		const nextItem = {
			name: fragmentCardName(item),
			price,
			inStock: isInStock && !isAuction && !isDisabled,
			isAuction
		};
		if (endsAt) nextItem.endsAt = endsAt;
		if (isClaimed) nextItem.isClaimed = true;
		const productId = item.dataset.productId?.trim();
		if (productId) nextItem.productId = productId;
		return nextItem;
	}
	function scrapeMarketplaceFragmentsFromDocument(document_) {
		const items = document_.querySelectorAll(FRAGMENT_CARD_SELECTORS);
		const result = [];
		const seen = new Set();
		for (const item of items) {
			const nextItem = parseFragmentProductCard(item);
			if (!nextItem) continue;
			const id = item.dataset.productId ?? `${nextItem.price}:${nextItem.name}`;
			if (seen.has(id)) continue;
			seen.add(id);
			result.push(nextItem);
		}
		return result;
	}
	function isMarketplaceFragmentsPath(path, search = "") {
		if (!path.includes("/marketplace")) return false;
		if (path.includes("/game-vault")) return false;
		const type = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("type");
		return type === "fragment" || type === null || type === "";
	}
	function hasMarketplaceFragmentPurchaseAttributes(document_) {
		for (const item of document_.querySelectorAll(FRAGMENT_CARD_SELECTORS)) if (item.dataset.productPurchased !== void 0) return true;
		return false;
	}
	async function waitForMarketplaceFragmentsDocument(timeoutMs = 12e3) {
		if (hasMarketplaceFragmentPurchaseAttributes(document)) return;
		await new Promise((resolve) => {
			let isSettled = false;
			const observer = new MutationObserver(() => {
				if (hasMarketplaceFragmentPurchaseAttributes(document)) finish();
			});
			const timer = setTimeout(finish, timeoutMs);
			function finish() {
				if (isSettled) return;
				isSettled = true;
				observer.disconnect();
				clearTimeout(timer);
				resolve();
			}
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		});
	}
	function mergeMarketplaceFragmentOffers(scraped, previous) {
		if (scraped.some((offer) => offer.isClaimed === true) || !previous?.length) return scraped;
		const prior = new Map(previous.map((offer) => [offer.productId ?? `${offer.price}:${offer.name}`, offer]));
		return scraped.map((offer) => {
			const key = offer.productId ?? `${offer.price}:${offer.name}`;
			const earlier = prior.get(key);
			if (earlier?.isClaimed === true && earlier.endsAt === offer.endsAt && offer.isClaimed !== true) return {
				...offer,
				isClaimed: true
			};
			return offer;
		});
	}
	function applyMarketplaceFragmentsDocument(next, document_) {
		const offers = scrapeMarketplaceFragmentsFromDocument(document_);
		if (offers.length === 0) return;
		next.marketplaceFragments = mergeMarketplaceFragmentOffers(offers, next.marketplaceFragments);
		next.marketplaceFragmentsScrapedAt = new Date().toISOString();
	}
	function normalizeCaps(raw) {
		const caps = raw ?? {};
		return {
			...DEFAULT_CAPS,
			...caps,
			dailyQuests: caps.dailyQuests ?? caps.communityEvent ?? "unknown",
			steamCommunityEvent: caps.steamCommunityEvent ?? "unknown"
		};
	}
	function isSiteState(value) {
		return typeof value === "object" && !!value && "caps" in value;
	}
	function withoutLegacyUpdatedAt(state) {
		const payload = { ...state };
		delete payload.updatedAt;
		return payload;
	}
	async function loadSiteState() {
		const raw = await _GM.getValue(SITE_STATE_KEY);
		const liveScrape = location.pathname.includes("/battle-pass") ? void 0 : takeBattlePassLiveScrape();
		if (!raw) return liveScrape ? {
			...emptySiteState(),
			battlePass: liveScrape
		} : void 0;
		try {
			const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
			if (!isSiteState(parsed)) return liveScrape ? {
				...emptySiteState(),
				battlePass: liveScrape
			} : void 0;
			const cleaned = withoutLegacyUpdatedAt(parsed);
			const withCaps = {
				...cleaned,
				caps: normalizeCaps(cleaned.caps)
			};
			if (!liveScrape) return withCaps;
			return {
				...withCaps,
				battlePass: mergeBattlePassLiveScrape(liveScrape, withCaps.battlePass)
			};
		} catch {
			return liveScrape ? {
				...emptySiteState(),
				battlePass: liveScrape
			} : void 0;
		}
	}
	async function saveSiteState(state) {
		await _GM.setValue(SITE_STATE_KEY, JSON.stringify(withoutLegacyUpdatedAt(state)));
	}
	function applyWatchTwitchFromDocument(next) {
		const progress = scrapeWatchTwitchProgressFromDocument(document, next.watchTwitch);
		if (progress) next.watchTwitch = progress;
	}
	function applyControlCenterPage(next) {
		if (!isControlCenterDocumentReady(document)) return;
		Object.assign(next.caps, scrapeControlCenterCaps());
		applySteamQuestsFromDocument(next, document);
		applyDailyQuestsFromDocument(next, document);
		applyWatchTwitchFromDocument(next);
		applyBattlePassEndFromDocument(next, document);
		applyBattlePassStartHintFromDocument(next, document);
		next.capsScrapedAt = new Date().toISOString();
		const banner = scrapeLiveCommunityEventBanner(document);
		if (banner) {
			next.caps.steamCommunityEvent = "available";
			if (next.communityEvent && !next.communityEvent.isLive) next.communityEvent = adoptLiveCommunityEventBanner(next.communityEvent, banner);
			return;
		}
		if (!next.communityEvent?.isLive) next.caps.steamCommunityEvent = "capped";
	}
	function applyCommunityEventPage(next) {
		const event = mergeCommunityEventScrape(scrapeCommunityEventFromDocument(document, location.pathname), next.communityEvent, { source: "visit" });
		next.communityEvent = event;
		next.caps.steamCommunityEvent = event.isLive ? "available" : "capped";
	}
	function applyBattlePassLivePage(next, path, shouldSkipUnsettled) {
		if (!path.includes("/battle-pass")) return;
		if (shouldSkipUnsettled && !isBattlePassLiveScrapeSettled(document)) return;
		const battlePass = scrapeBattlePass();
		if (!battlePass) return;
		next.battlePass = mergeBattlePassScrape(battlePass, next.battlePass);
		markBattlePassPageVisit(battlePass.scrapedAt);
	}
	function applyLiveDocumentToSiteState(next, options = {}) {
		const path = location.pathname;
		const userArpTier = scrapeUserArpTierFromDocument(document);
		if (userArpTier !== void 0) next.userArpTier = userArpTier;
		applyRedeemableArpFromDocument(next, document);
		if (path.includes("/control-center") && !path.includes("/battle-pass")) applyControlCenterPage(next);
		if (path.includes("/steam/questsetup") || path.includes("/rewards/terms") || path.includes("/faq-contact")) applyWatchTwitchFromDocument(next);
		if (path.includes("/marketplace") || path.includes("/game-vault")) applyGameVaultDocument(next, document);
		if (isMarketplaceFragmentsPath(path, location.search) || path.includes("/marketplace")) applyMarketplaceFragmentsDocument(next, document);
		applyBattlePassLivePage(next, path, options.skipUnsettledBattlePass === true);
		if (path.includes("/arp-log") && isArpLogDocumentReady(document)) next.arpLog = mergeArpLogScrape(scrapeArpLogFromDocument(document), next.arpLog);
		if (path.includes("/steam/community-event")) applyCommunityEventPage(next);
		if (/\/steam\/quests\/.+/.test(path)) applySteamQuestDetailFromDocument(next, document, path);
		next.caps = applyArpLogActivityCaps(next.caps, next.arpLog);
		if (next.communityEvent) next.communityEvent = reconcileCommunityEventWithArpLog(next.communityEvent, next.arpLog);
	}
	async function refreshSiteStateFromPage() {
		const previous = await loadSiteState() ?? emptySiteState();
		if (location.pathname.includes("/arp-log")) await waitForArpLogDocument();
		if (location.pathname.includes("/battle-pass")) await waitForBattlePassDocument();
		if (location.pathname.includes("/steam/community-event")) await waitForCommunityEventDocument();
		if (location.pathname.includes("/control-center") && !location.pathname.includes("/battle-pass")) await waitForControlCenterDocument();
		if (/\/steam\/quests\/.+/.test(location.pathname)) await waitForSteamQuestDetailDocument();
		if (location.pathname.includes("/game-vault") || location.pathname.includes("/marketplace/game-vault")) await waitForGameVaultDocument();
		if (isMarketplaceFragmentsPath(location.pathname, location.search) && !location.pathname.includes("/game-vault")) await waitForMarketplaceFragmentsDocument();
		const next = {
			...previous,
			caps: { ...previous.caps }
		};
		applyLiveDocumentToSiteState(next);
		await saveSiteState(next);
		return next;
	}
	function watchLiveSiteStatePage(options) {
		if (!options.isPage || document.documentElement.dataset[options.datasetFlag] === "1") return;
		document.documentElement.dataset[options.datasetFlag] = "1";
		let debounceTimer;
		let lastSignature = "";
		let lastPersistedReadyToClaim;
		let isPersisting = false;
		let isPendingAfterPersist = false;
		const persistIfChanged = async () => {
			if (!options.isReady(document)) return;
			const signature = options.signature(document);
			if (signature === lastSignature) return;
			if (isPersisting) {
				isPendingAfterPersist = true;
				return;
			}
			isPersisting = true;
			try {
				if (options.datasetFlag === "aoBpWatch") stashBattlePassLiveScrape();
				const state = await refreshSiteStateFromPage();
				lastSignature = signature;
				if (options.datasetFlag === "aoBpWatch") {
					lastPersistedReadyToClaim = state.battlePass?.readyToClaim ?? 0;
					clearBattlePassLiveScrape();
				}
				await options.onPersist?.(state);
			} finally {
				isPersisting = false;
				if (isPendingAfterPersist) {
					isPendingAfterPersist = false;
					persistIfChanged();
				}
			}
		};
		const schedule = () => {
			if (debounceTimer !== void 0) clearTimeout(debounceTimer);
			debounceTimer = setTimeout(() => {
				debounceTimer = void 0;
				persistIfChanged();
			}, 250);
		};
		const flushOnLeave = () => {
			if (options.datasetFlag === "aoBpWatch") {
				const signature = options.isReady(document) ? options.signature(document) : "";
				const readyToClaim = signature ? Number(signature.split(":", 1)[0] ?? NaN) : NaN;
				if (lastPersistedReadyToClaim === void 0 || Number.isNaN(readyToClaim) || readyToClaim <= lastPersistedReadyToClaim) stashBattlePassLiveScrape();
			}
			if (debounceTimer !== void 0) {
				clearTimeout(debounceTimer);
				debounceTimer = void 0;
			}
			persistIfChanged();
		};
		window.addEventListener("pagehide", flushOnLeave);
		document.addEventListener("visibilitychange", () => {
			if (document.visibilityState === "hidden") flushOnLeave();
		});
		(async () => {
			await options.waitForReady();
			await persistIfChanged();
			new MutationObserver(schedule).observe(document.documentElement, {
				childList: true,
				subtree: true,
				characterData: true
			});
			if (!options.clickSelector) return;
			const clickSelector = options.clickSelector;
			document.addEventListener("click", (event) => {
				const target = event.target;
				if (!(target instanceof Element)) return;
				if (!target.closest(clickSelector)) return;
				(async () => {
					const before = options.signature(document);
					const startedAt = Date.now();
					while (Date.now() - startedAt < 5e3) {
						await new Promise((resolve) => {
							setTimeout(resolve, 100);
						});
						if (options.signature(document) !== before) {
							if (options.datasetFlag === "aoBpWatch") stashBattlePassLiveScrape();
							await persistIfChanged();
							return;
						}
					}
					schedule();
				})();
			}, { capture: true });
		})();
	}
	function watchBattlePassPage(onPersist) {
		watchLiveSiteStatePage({
			isPage: location.pathname.includes("/battle-pass"),
			datasetFlag: "aoBpWatch",
			isReady: isBattlePassLiveScrapeSettled,
			signature: battlePassClaimSignature,
			waitForReady: async () => {
				markBattlePassPageVisit();
				await waitForBattlePassDocument();
			},
			...onPersist && { onPersist },
			clickSelector: ".bp-popup__claim-btn"
		});
	}
	function watchControlCenterPage(onPersist) {
		watchLiveSiteStatePage({
			isPage: location.pathname.includes("/control-center") && !location.pathname.includes("/battle-pass"),
			datasetFlag: "aoCcWatch",
			isReady: isControlCenterActivityReady,
			signature: controlCenterActivitySignature,
			waitForReady: waitForControlCenterDocument,
			...onPersist && { onPersist }
		});
	}
	function watchArpLogPage(onPersist) {
		watchLiveSiteStatePage({
			isPage: location.pathname.includes("/arp-log"),
			datasetFlag: "aoArpWatch",
			isReady: isArpLogDocumentReady,
			signature: arpLogSignature,
			waitForReady: waitForArpLogDocument,
			...onPersist && { onPersist }
		});
	}
	function watchCommunityEventPage(onPersist) {
		watchLiveSiteStatePage({
			isPage: location.pathname.includes("/steam/community-event"),
			datasetFlag: "aoCeWatch",
			isReady: isCommunityEventDocumentReady,
			signature: communityEventSignature,
			waitForReady: waitForCommunityEventDocument,
			...onPersist && { onPersist }
		});
	}
	function watchGameVaultPage(onPersist) {
		watchLiveSiteStatePage({
			isPage: location.pathname.includes("/game-vault") || location.pathname.includes("/marketplace/game-vault"),
			datasetFlag: "aoVaultWatch",
			isReady: isGameVaultDocumentReady,
			signature: (document_) => [
				isGameVaultDocumentReady(document_) ? "1" : "0",
				document_.querySelectorAll("[data-product-price]").length,
				/already claimed a game this month/i.test(document_.body.textContent) ? "1" : "0"
			].join(":"),
			waitForReady: waitForGameVaultDocument,
			...onPersist && { onPersist }
		});
	}
	function watchMarketplaceFragmentsPage(onPersist) {
		watchLiveSiteStatePage({
			isPage: isMarketplaceFragmentsPath(location.pathname, location.search) && !location.pathname.includes("/game-vault"),
			datasetFlag: "aoMarketWatch",
			isReady: (document_) => hasMarketplaceFragmentPurchaseAttributes(document_) || document_.querySelectorAll("[data-product-price]").length === 0,
			signature: (document_) => [...document_.querySelectorAll("[data-product-purchased]")].map((node) => `${node.dataset.productId ?? ""}:${node.dataset.productPurchased ?? ""}`).join("|"),
			waitForReady: waitForMarketplaceFragmentsDocument,
			...onPersist && { onPersist }
		});
	}
	function watchSteamQuestDetailPage(onPersist) {
		watchLiveSiteStatePage({
			isPage: /\/steam\/quests\/.+/.test(location.pathname),
			datasetFlag: "aoQuestWatch",
			isReady: hasSteamPlayEligibilitySignal,
			signature: (document_) => [
				hasSteamPlayEligibilitySignal(document_) ? "1" : "0",
				document_.querySelector(".btn-start-quest, a[href^=\"steam://\"]") ? "eligible" : "",
				/completed this quest/i.test(document_.body.textContent) ? "complete" : ""
			].join(":"),
			waitForReady: waitForSteamQuestDetailDocument,
			...onPersist && { onPersist }
		});
	}
	async function applySteamFreeToPlayResolution(next) {
		await resolveSiteStateSteamFreeToPlay(next);
		const cap = steamQuestsCapFromRows(next.steamQuests?.quests ?? []);
		if (cap) next.caps.steamQuests = cap;
	}
	function emptySiteState() {
		return {
			caps: { ...DEFAULT_CAPS },
			gameVault: []
		};
	}
	function isActivityAvailable(caps, key) {
		return caps[key] !== "capped";
	}
	function isActivityPending(caps, key) {
		const status = caps[key];
		return status === "available" || status !== "capped" && [
			"steamQuests",
			"dailyQuests",
			"steamCommunityEvent"
		].includes(key);
	}
	function resolveNow(context) {
		return context.nowMs ?? Date.now();
	}
	function combinations(items, k) {
		if (k === 0) return [[]];
		if (items.length < k) return [];
		const [first, ...rest] = items;
		if (first === void 0) return [];
		const withFirst = combinations(rest, k - 1).map((c) => [first, ...c]);
		const withoutFirst = combinations(rest, k);
		return [...withFirst, ...withoutFirst];
	}
	function msUntilNextUtcMidnight(now = Date.now()) {
		const date = new Date(now);
		return Math.max(0, Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1) - now);
	}
	function msUntilNextSteamQuestWeek(now = Date.now()) {
		const date = new Date(now);
		const day = date.getUTCDay();
		const daysUntilMonday = day === 1 ? 7 : (8 - day) % 7;
		return Math.max(0, Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + daysUntilMonday) - now);
	}
	function isResetInWearWindow(delayMs, waitMs = 0, horizonMs = COOLDOWN_MS) {
		return delayMs > waitMs && delayMs <= waitMs + horizonMs;
	}
	function wearWindowOverlapMs(availableFromMs, availableUntilMs, waitMs = 0, horizonMs = COOLDOWN_MS) {
		return Math.max(0, Math.min(availableUntilMs, waitMs + horizonMs) - Math.max(availableFromMs, waitMs));
	}
	function canCompleteInWearWindow(availableFromMs, availableUntilMs, waitMs, durationMs, horizonMs = COOLDOWN_MS) {
		const overlap = wearWindowOverlapMs(availableFromMs, availableUntilMs, waitMs, horizonMs);
		return durationMs <= 0 ? overlap > 0 : overlap >= durationMs;
	}
	function canCompleteOutsideWearWindow(availableFromMs, availableUntilMs, waitMs, durationMs, horizonMs = COOLDOWN_MS, deadlineBufferMs = UTC_DAILY_END_BUFFER_MS) {
		const deadline = availableUntilMs - deadlineBufferMs;
		const lockStartMs = waitMs === 0 && availableFromMs <= 0 ? availableFromMs + durationMs : waitMs;
		if (Math.min(deadline, lockStartMs) - availableFromMs >= durationMs) return true;
		return deadline - Math.max(availableFromMs, waitMs + horizonMs) >= durationMs;
	}
	function completableUtcDayStarts(waitMs, durationMs, options) {
		const midnight = msUntilNextUtcMidnight(options.now ?? Date.now());
		const horizonMs = options.horizonMs ?? 864e5;
		const starts = [];
		if (options.todayAvailable && canCompleteInWearWindow(0, midnight, waitMs, durationMs, horizonMs)) starts.push(0);
		for (let day = 0; day < 3; day += 1) {
			const dayStart = midnight + day * MS_PER_DAY;
			if (dayStart >= waitMs + horizonMs) break;
			if (canCompleteInWearWindow(dayStart, dayStart + 864e5, waitMs, durationMs, horizonMs)) starts.push(dayStart);
		}
		return starts;
	}
	function isWeeklyForcedIntoLock(weekendMs, waitMs, horizonMs = COOLDOWN_MS) {
		return waitMs + horizonMs >= weekendMs;
	}
	function comboEquipWaitMs(combo, owned, settings, slotLocks, now = Date.now()) {
		if (isSameLoadout$1(combo, currentLoadout(owned))) return 0;
		const comboIds = new Set(combo.map((artifact) => artifact.instanceId));
		let waitMs = 0;
		for (const position of [
			1,
			2,
			3
		]) {
			const equipped = owned.find((artifact) => artifact.equippedPosition === position);
			if (equipped && comboIds.has(equipped.instanceId)) continue;
			waitMs = Math.max(waitMs, showroomCooldownRemainingMs(settings, position, {
				...slotLocks && { slotLocks },
				...typeof equipped?.slotLocked === "boolean" && { equippedSlotLocked: equipped.slotLocked },
				now
			}));
		}
		return waitMs;
	}
	function pinHorizonMs(siteState, now = Date.now()) {
		const untilReset = msUntilNextUtcMidnight(now);
		const event = siteState.communityEvent;
		if (!event?.isLive || !canEarnCommunityEventArp(event)) return untilReset;
		if (breakDownCommunityEventPending(event).waitingCommunityArp <= 0) return untilReset;
		const eta = estimateNextCommunityUnlock(event, now);
		return eta === void 0 || eta.etaMs > 864e5 ? untilReset : Math.min(untilReset, eta.etaMs);
	}
	function pinnedEquippedArtifacts(owned, settings, siteState, slotLocks) {
		const horizonMs = pinHorizonMs(siteState);
		return owned.filter((artifact) => {
			if (artifact.equippedPosition === void 0 || !isShowroomSlotLocked(artifact.equippedPosition, {
				...slotLocks && { slotLocks },
				...typeof artifact.slotLocked === "boolean" && { equippedSlotLocked: artifact.slotLocked }
			})) return false;
			const remaining = showroomCooldownRemainingMs(settings, artifact.equippedPosition, {
				...slotLocks && { slotLocks },
				...typeof artifact.slotLocked === "boolean" && { equippedSlotLocked: artifact.slotLocked }
			});
			if (remaining > 0) return remaining >= horizonMs;
			return settings.slotCooldowns.every((entry) => entry.position !== artifact.equippedPosition);
		});
	}
	function combinationsWithPinned(owned, size, pinned) {
		if (pinned.length >= size) return [pinned.slice(0, size)];
		const pinnedIds = new Set(pinned.map((artifact) => artifact.instanceId));
		return combinations(owned.filter((artifact) => !pinnedIds.has(artifact.instanceId)), size - pinned.length).map((extra) => [...pinned, ...extra]);
	}
	function activeSets(familyIds) {
		return ARTIFACT_SETS.filter((set) => !set.unconfirmed && set.memberIds.every((id) => familyIds.includes(id)));
	}
	function resolveOwnedList(context) {
		const { snapshot, settings } = context;
		if (settings.preferScraped && snapshot.artifacts.length > 0) return snapshot.artifacts;
		if (settings.manualArtifacts.length > 0) return settings.manualArtifacts.map((manual, index) => {
			const family = getArtifactById(manual.familyId);
			const owned = {
				instanceId: manual.instanceId ?? -(index + 1),
				familyId: manual.familyId,
				displayName: family ? displayNameFor(family, manual.tier) : manual.familyId,
				tier: manual.tier,
				category: family?.category ?? "Weapon",
				maxLevel: manual.tier >= ArtifactTier.Interstellar,
				perkDescription: ""
			};
			const upgradeCost = fragmentCostToUpgradeFrom(manual.tier);
			if (upgradeCost !== void 0) owned.upgradeCost = upgradeCost;
			if (manual.equippedPosition !== void 0) owned.equippedPosition = manual.equippedPosition;
			return owned;
		});
		return snapshot.artifacts;
	}
	function currentLoadout(owned) {
		return owned.filter((artifact) => artifact.equippedPosition !== void 0).toSorted((left, right) => (left.equippedPosition ?? 0) - (right.equippedPosition ?? 0));
	}
	function isSameLoadout$1(left, right) {
		if (left.length !== right.length) return false;
		const rightIds = new Set(right.map((artifact) => artifact.instanceId));
		return left.every((artifact) => rightIds.has(artifact.instanceId));
	}
	function buildContext(snapshot, settings, siteState, nowMs) {
		const context = {
			snapshot,
			settings,
			siteState: siteState ?? emptySiteState()
		};
		if (nowMs !== void 0) context.nowMs = nowMs;
		return context;
	}
	function emptyBonuses() {
		return {
			steamQuests: 0,
			watchTwitch: 0,
			dailyCalendar: 0,
			timeOnSite: 0,
			discordPoll: 0,
			marketDiscountPct: 0,
			allArpPct: 0,
			communityPlaytimePct: 0
		};
	}
	function applyEffect(bonuses, type, value) {
		switch (type) {
			case ArtifactEffectType.SteamQuests:
				bonuses.steamQuests += value;
				break;
			case ArtifactEffectType.WatchTwitch:
				bonuses.watchTwitch += value;
				break;
			case ArtifactEffectType.DailyCalendar:
				bonuses.dailyCalendar += value;
				break;
			case ArtifactEffectType.TimeOnSite:
				bonuses.timeOnSite += value;
				break;
			case ArtifactEffectType.DiscordPoll:
				bonuses.discordPoll += value;
				break;
			case ArtifactEffectType.MarketDiscountPct:
				bonuses.marketDiscountPct += Math.abs(value);
				break;
			case ArtifactEffectType.AllArpPct:
				bonuses.allArpPct += value;
				break;
			case ArtifactEffectType.CommunityPlaytimePct: bonuses.communityPlaytimePct += value;
		}
	}
	function applySetBonuses(bonuses, familyIds) {
		for (const set of activeSets(familyIds)) {
			const arpEffects = set.effects.filter((effect) => effect.unit !== "cosmetic");
			for (const effect of arpEffects) applyEffect(bonuses, effect.type, effect.value);
		}
	}
	function collectBonuses(owned) {
		const bonuses = emptyBonuses();
		for (const item of owned) {
			const family = getArtifactById(item.familyId);
			if (!family) continue;
			applyEffect(bonuses, family.effectType, getNumericEffect(family, item.tier));
		}
		applySetBonuses(bonuses, owned.map((artifact) => artifact.familyId));
		return bonuses;
	}
	function activityStatsForArtifacts(artifacts) {
		const bonuses = collectBonuses(artifacts);
		return {
			allArpPct: bonuses.allArpPct,
			steamQuestsFlat: bonuses.steamQuests,
			watchTwitchFlat: bonuses.watchTwitch,
			dailyCalendarFlat: bonuses.dailyCalendar,
			discordPollFlat: bonuses.discordPoll,
			timeOnSiteFlat: bonuses.timeOnSite,
			marketDiscountPct: bonuses.marketDiscountPct
		};
	}
	function setBreakdownParts(breakdown, key, base, categoryBonus = 0) {
		const value = base + categoryBonus;
		if (value === 0) return 0;
		breakdown[key] = {
			base,
			categoryBonus
		};
		return value;
	}
	function plannedEquipLabel(change) {
		return `${change.displayName} → slot ${change.position}`;
	}
	function maxSlotCooldownMs(settings, current, slotLocks, now = Date.now()) {
		return Math.max(0, ...[
			1,
			2,
			3
		].map((position) => {
			const equippedSlotLocked = current?.artifacts.find((artifact) => artifact.equippedPosition === position)?.slotLocked;
			return showroomCooldownRemainingMs(settings, position, {
				now,
				...slotLocks && { slotLocks },
				...typeof equippedSlotLocked === "boolean" && { equippedSlotLocked }
			});
		}));
	}
	function hasAnySlotOnCooldown(options = {}) {
		return [
			1,
			2,
			3
		].some((position) => isSlotLockedForEquip(options.current, position, options.slotLocks));
	}
	function isSlotLockedForEquip(current, position, slotLocks) {
		const equipped = current?.artifacts.find((artifact) => artifact.equippedPosition === position);
		return isShowroomSlotLocked(position, {
			...slotLocks && { slotLocks },
			...typeof equipped?.slotLocked === "boolean" && { equippedSlotLocked: equipped.slotLocked }
		});
	}
	function loadoutMonthlyScore(artifacts) {
		const bonuses = collectBonuses(artifacts);
		return bonuses.allArpPct * MONTHLY_ARP_FOR_PCT + bonuses.steamQuests * (MONTHLY_CATEGORY_USES[ArtifactEffectType.SteamQuests] ?? 0) + bonuses.watchTwitch * (MONTHLY_CATEGORY_USES[ArtifactEffectType.WatchTwitch] ?? 0) + bonuses.dailyCalendar * (MONTHLY_CATEGORY_USES[ArtifactEffectType.DailyCalendar] ?? 0) + bonuses.timeOnSite * (MONTHLY_CATEGORY_USES[ArtifactEffectType.TimeOnSite] ?? 0) + bonuses.discordPoll * (MONTHLY_CATEGORY_USES[ArtifactEffectType.DiscordPoll] ?? 0) + bonuses.marketDiscountPct * 1e3 + bonuses.communityPlaytimePct * 200;
	}
	function marginalEquipScore(artifact, basis) {
		return loadoutMonthlyScore([...basis, artifact]) - loadoutMonthlyScore(basis);
	}
	function compareByName(left, right) {
		return left.displayName.localeCompare(right.displayName, void 0, { sensitivity: "base" });
	}
	function sortByMarginalEquipPriority(pieces, basis) {
		return pieces.toSorted((left, right) => {
			const scoreDelta = marginalEquipScore(right, basis) - marginalEquipScore(left, basis);
			return scoreDelta === 0 ? compareByName(left, right) : scoreDelta;
		});
	}
	function pickImmediateEquips(kept, remaining, slotCount) {
		const fillCount = Math.min(slotCount, remaining.length);
		if (fillCount <= 0) return [];
		let bestSubset = [];
		let bestScore = Number.NEGATIVE_INFINITY;
		for (const subset of combinations(remaining, fillCount)) {
			const score = loadoutMonthlyScore([...kept, ...subset]);
			if (score < bestScore) continue;
			if (score > bestScore) {
				bestScore = score;
				bestSubset = subset;
				continue;
			}
			const bestKey = bestSubset.map((item) => item.displayName).join("|");
			if (subset.map((item) => item.displayName).join("|").localeCompare(bestKey) < 0) bestSubset = subset;
		}
		const ordered = [];
		const pool = [...bestSubset];
		const basis = [...kept];
		while (pool.length > 0) {
			pool.sort((left, right) => {
				const scoreDelta = marginalEquipScore(right, basis) - marginalEquipScore(left, basis);
				return scoreDelta === 0 ? compareByName(left, right) : scoreDelta;
			});
			const next = pool.shift();
			if (!next) break;
			ordered.push(next);
			basis.push(next);
		}
		return ordered;
	}
	function slotCooldownRemainingMs(position, currentBySlot, settings, nowMs, slotLocks) {
		const equippedSlotLocked = currentBySlot.get(position)?.slotLocked;
		return showroomCooldownRemainingMs(settings, position, {
			now: nowMs,
			...slotLocks && { slotLocks },
			...typeof equippedSlotLocked === "boolean" && { equippedSlotLocked }
		});
	}
	function planLaterEquips(options) {
		const laterSlots = options.slots.filter((position) => options.lockedSlots.includes(position) && !options.keptSlots.has(position)).toSorted((left, right) => slotCooldownRemainingMs(left, options.currentBySlot, options.settings, options.nowMs, options.slotLocks) - slotCooldownRemainingMs(right, options.currentBySlot, options.settings, options.nowMs, options.slotLocks));
		laterSlots.push(...options.leftoverFreeSlots);
		const laterArtifacts = sortByMarginalEquipPriority(options.combo.filter((artifact) => !options.placedIds.has(artifact.instanceId)), [...options.kept, ...options.nowArtifacts]);
		const later = [];
		for (const artifact of laterArtifacts) {
			const position = laterSlots.shift();
			if (position === void 0) break;
			const replaced = options.currentBySlot.get(position);
			later.push({
				artifactId: artifact.instanceId,
				position,
				displayName: artifact.displayName,
				...replaced && { replacedDisplayName: replaced.displayName }
			});
		}
		return later;
	}
	function assembleLoadoutPlan(now, later, lockedSlots, currentBySlot, settings, nowMs, slotLocks) {
		const waitTargets = later.length > 0 ? later.map((change) => change.position) : lockedSlots;
		const waitMs = Math.max(0, ...waitTargets.map((position) => slotCooldownRemainingMs(position, currentBySlot, settings, nowMs, slotLocks)));
		const waitingLater = waitMs > 0 ? later : [];
		if (waitMs <= 0) now.push(...later);
		return {
			now,
			later: waitingLater,
			laterNames: waitingLater.map((item) => plannedEquipLabel(item)),
			lockedSlots,
			waitMs
		};
	}
	function planLoadoutChanges(combo, current, settings, slotLocks, nowMs = Date.now()) {
		const slots = [
			1,
			2,
			3
		];
		const lockedSlots = slots.filter((position) => isSlotLockedForEquip(current, position, slotLocks));
		const currentBySlot = new Map();
		const equippedArtifacts = current?.artifacts ?? [];
		for (const artifact of equippedArtifacts) if (artifact.equippedPosition !== void 0) currentBySlot.set(artifact.equippedPosition, artifact);
		const comboIds = new Set(combo.map((artifact) => artifact.instanceId));
		const placedIds = new Set();
		const reservedSlots = new Set();
		const keptSlots = new Set();
		const kept = [];
		for (const position of slots) {
			const equipped = currentBySlot.get(position);
			if (equipped && comboIds.has(equipped.instanceId)) {
				placedIds.add(equipped.instanceId);
				reservedSlots.add(position);
				keptSlots.add(position);
				kept.push(equipped);
				continue;
			}
			if (lockedSlots.includes(position)) reservedSlots.add(position);
		}
		const remaining = combo.filter((artifact) => !placedIds.has(artifact.instanceId));
		const freeSlots = slots.filter((position) => !reservedSlots.has(position) && !lockedSlots.includes(position));
		const nowArtifacts = pickImmediateEquips(kept, remaining, freeSlots.length);
		const now = [];
		for (const artifact of nowArtifacts) {
			const position = freeSlots.shift();
			if (position === void 0) break;
			const replaced = currentBySlot.get(position);
			now.push({
				artifactId: artifact.instanceId,
				position,
				displayName: artifact.displayName,
				...replaced && { replacedDisplayName: replaced.displayName }
			});
			placedIds.add(artifact.instanceId);
		}
		return assembleLoadoutPlan(now, planLaterEquips({
			combo,
			placedIds,
			kept,
			nowArtifacts,
			slots,
			lockedSlots,
			keptSlots,
			leftoverFreeSlots: freeSlots,
			currentBySlot,
			settings,
			nowMs,
			...slotLocks && { slotLocks }
		}), lockedSlots, currentBySlot, settings, nowMs, slotLocks);
	}
	function artifactsAfterImmediateEquip(current, best, plan) {
		const bySlot = new Map();
		const equipped = current?.artifacts ?? [];
		for (const artifact of equipped) if (artifact.equippedPosition !== void 0) bySlot.set(artifact.equippedPosition, artifact);
		for (const change of plan.now) {
			const incoming = best.artifacts.find((artifact) => artifact.instanceId === change.artifactId);
			if (!incoming) continue;
			bySlot.set(change.position, {
				...incoming,
				equippedPosition: change.position
			});
		}
		return bySlot.values().toArray();
	}
	function formatMs(ms) {
		const days = Math.floor(ms / MS_PER_DAY);
		const hours = Math.floor(ms % MS_PER_DAY / MS_PER_HOUR);
		if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
		const mins = Math.floor(ms % MS_PER_HOUR / MS_PER_MINUTE);
		if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
		if (hours > 0) return `${hours}h`;
		return mins > 0 ? `${mins}m` : "<1m";
	}
	function msUntilUtcMidnight(now = new Date()) {
		const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
		return Math.max(0, next - now.getTime());
	}
	function utcResetDeadlineLabel(now = new Date()) {
		return `${formatMs(msUntilUtcMidnight(now))} left`;
	}
	function sortArtifactsForDisplay(artifacts) {
		if (artifacts.every((artifact) => artifact.equippedPosition !== void 0)) return artifacts.toSorted((left, right) => (left.equippedPosition ?? 0) - (right.equippedPosition ?? 0));
		return artifacts.toSorted((left, right) => left.displayName.localeCompare(right.displayName, void 0, { sensitivity: "base" }));
	}
	function artifactsForDisplay(combo) {
		return combo.displayArtifacts ?? sortArtifactsForDisplay(combo.artifacts);
	}
	function loadoutLabel(artifacts) {
		return !artifacts || artifacts.length === 0 ? "—" : sortArtifactsForDisplay(artifacts).map((artifact) => artifact.displayName).join(" + ");
	}
	function comboLabel(result) {
		return result ? loadoutLabel(artifactsForDisplay(result)) : "—";
	}
	function loadoutSetNames(artifacts) {
		return !artifacts || artifacts.length === 0 ? [] : activeSets(artifacts.map((artifact) => artifact.familyId)).map((set) => set.name);
	}
	function isSameLoadout(left, right) {
		if (!left || !right || left.length === 0 || right.length === 0) return false;
		return isSameLoadout$1(left, right);
	}
	function formatLockedSlotParts(settings, lockedSlots, slotLocks, now = Date.now()) {
		return lockedSlots.map((position) => {
			const remaining = showroomCooldownRemainingMs(settings, position, {
				now,
				...slotLocks && { slotLocks }
			});
			const estimateTag = settings.slotCooldowns.find((slot) => slot.position === position)?.estimated === true ? ", estimated" : "";
			return remaining <= 0 ? `slot ${position} (locked${estimateTag})` : `slot ${position} (${formatMs(remaining)} left${estimateTag})`;
		});
	}
	function artifactsInPlannedSlotOrder(combo, context) {
		const plan = planLoadoutChanges(combo, context.current, context.settings, context.slotLocks);
		const bySlot = new Map();
		const comboById = new Map(combo.map((artifact) => [artifact.instanceId, artifact]));
		const currentArtifacts = context.current?.artifacts ?? [];
		for (const artifact of currentArtifacts) if (artifact.equippedPosition !== void 0 && comboById.has(artifact.instanceId)) bySlot.set(artifact.equippedPosition, artifact);
		for (const change of plan.now) placeComboInSlot(bySlot, comboById, change.artifactId, change.position);
		for (const change of plan.later) placeComboInSlot(bySlot, comboById, change.artifactId, change.position);
		const ordered = [];
		for (const position of [
			1,
			2,
			3
		]) {
			const artifact = bySlot.get(position);
			if (!artifact) continue;
			ordered.push({
				...artifact,
				equippedPosition: position
			});
		}
		return ordered;
	}
	function placeComboInSlot(bySlot, comboById, artifactId, position) {
		if (position === void 0) return;
		const incoming = comboById.get(artifactId);
		if (!incoming) return;
		bySlot.set(position, incoming);
	}
	function attachLoadoutDisplayOrder(result, settings) {
		const context = {
			settings,
			...result.current !== void 0 && { current: result.current },
			...result.slotLocks !== void 0 && { slotLocks: result.slotLocks }
		};
		const decorate = (combo) => {
			if (!combo) return;
			combo.displayArtifacts = artifactsInPlannedSlotOrder(combo.artifacts, context);
		};
		decorate(result.best);
		decorate(result.current);
		for (const combo of result.alternatives) decorate(combo);
		decorate(result.allArpLoadout);
		decorate(result.monthlyMetaLoadout);
		decorate(result.marketDiscountLoadout);
		if (result.deferredAllArp) result.deferredAllArp.displayArtifacts = artifactsInPlannedSlotOrder(result.deferredAllArp.artifacts, context);
		if (result.deferredSteam) result.deferredSteam.displayArtifacts = artifactsInPlannedSlotOrder(result.deferredSteam.artifacts, context);
		return result;
	}
	function escapeHtml(value) {
		return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;").replaceAll("'", "&#39;");
	}
	function cssDeclarations(layout) {
		return layout.map(([property, value]) => `${property}: ${value};`).join("\n        ");
	}
	function buildOptimizerCss() {
		return `
      #${BACKDROP_ID} {
        display: none;
        ${cssDeclarations(BACKDROP_LAYOUT)}
      }
      #${MODAL_ID} {
        display: none;
        ${cssDeclarations(MODAL_LAYOUT)}
        background: transparent;
      }
      #${INLINE_ID},
      #${CC_PANEL_ID},
      #${ACH_PANEL_ID} {
        display: block;
        margin: 16px 0;
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
      }
      body > #${INLINE_ID},
      body > #${CC_PANEL_ID},
      body > #${ACH_PANEL_ID},
      html > #${INLINE_ID},
      html > #${CC_PANEL_ID},
      html > #${ACH_PANEL_ID} {
        margin: 88px auto 16px;
        padding: 0 16px;
        max-width: 1100px;
      }
      #${DIALOG_ID} {
        position: fixed;
        inset: 0;
        z-index: 10002;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      #${DIALOG_ID}[hidden] {
        display: none !important;
      }
      #${DIALOG_ID} .ao-dialog-scrim {
        position: absolute;
        inset: 0;
        background: rgba(0, 0, 0, 0.85);
      }
      #${DIALOG_ID} .ao-dialog {
        position: relative;
        z-index: 1;
        width: min(420px, 92vw);
        background: #1a1a1a;
        color: #fff;
        border: 1px solid #00bc8c;
        border-radius: 8px;
        padding: 20px;
        box-shadow: 0 12px 40px rgba(0, 0, 0, 0.85);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
        line-height: 1.45;
      }
      #${DIALOG_ID} .ao-dialog-title {
        margin: 0 0 10px;
        color: #00bc8c;
        font-size: 1.1em;
        font-weight: bold;
      }
      #${DIALOG_ID} .ao-dialog-message {
        margin: 0 0 16px;
        color: #eee;
        white-space: pre-wrap;
      }
      #${DIALOG_ID} .ao-dialog-box {
        margin: 0 0 16px;
        padding: 10px 12px;
        background: #111;
        border: 1px solid #333;
        border-radius: 6px;
        color: #ccc;
        font-size: 13px;
        line-height: 1.4;
      }
      #${DIALOG_ID} .ao-dialog-box-title {
        margin: 0 0 6px;
        color: #9ad8c4;
        font-size: 12px;
        font-weight: 600;
      }
      #${DIALOG_ID} .ao-dialog-box-line {
        margin: 0;
        white-space: pre-wrap;
      }
      #${DIALOG_ID} .ao-dialog-box-line + .ao-dialog-box-line {
        margin-top: 2px;
      }
      #${DIALOG_ID} .ao-dialog-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: flex-end;
      }
      #${DIALOG_ID} button {
        background: #00bc8c;
        color: #fff;
        border: none;
        padding: 6px 12px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
      }
      #${DIALOG_ID} button.ao-secondary {
        background: #555;
      }
      #${DIALOG_ID} button.ao-danger {
        background: #e74c3c;
      }
      #${TWITCH_SETTINGS_ID} {
        position: fixed;
        inset: 0;
        z-index: 10002;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      #${TWITCH_SETTINGS_ID} .ao-dialog-scrim {
        position: absolute;
        inset: 0;
        background: rgba(0, 0, 0, 0.85);
      }
      #${TWITCH_SETTINGS_ID} .ao-dialog {
        position: relative;
        z-index: 1;
        width: min(480px, 94vw);
        max-height: 90vh;
        overflow-y: auto;
        background: #1a1a1a;
        color: #fff;
        border: 1px solid #00bc8c;
        border-radius: 8px;
        padding: 20px;
        box-shadow: 0 12px 40px rgba(0, 0, 0, 0.85);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
        line-height: 1.45;
      }
      #${TWITCH_SETTINGS_ID} .ao-dialog-title {
        margin: 0 0 10px;
        color: #00bc8c;
        font-size: 1.15em;
        font-weight: bold;
      }
      #${TWITCH_SETTINGS_ID} .ao-heading {
        color: #00bc8c;
        font-size: 1.05em;
        font-weight: bold;
        margin: 14px 0 8px;
      }
      #${TWITCH_SETTINGS_ID} .ao-heading:first-of-type {
        margin-top: 0;
      }
      #${TWITCH_SETTINGS_ID} .ao-muted {
        color: #aaa;
        font-size: 0.9em;
        margin: 0 0 6px;
      }
      #${TWITCH_SETTINGS_ID} .ao-pick-rules {
        list-style: none;
        margin: 6px 0;
        padding: 0;
      }
      #${TWITCH_SETTINGS_ID} .ao-pick-rule {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 4px 0;
        color: #fff;
      }
      #${TWITCH_SETTINGS_ID} .ao-pick-rule-label {
        flex: 1;
        min-width: 0;
      }
      #${TWITCH_SETTINGS_ID} textarea.ao-textarea,
      #${TWITCH_SETTINGS_ID} input[type="text"] {
        display: block;
        width: 100%;
        box-sizing: border-box;
        margin: 6px 0 8px;
        padding: 6px 8px;
        background: #2a2a2a;
        color: #fff;
        border: 1px solid #555;
        border-radius: 3px;
        font-size: 14px;
        font-family: inherit;
      }
      #${TWITCH_SETTINGS_ID} textarea.ao-textarea {
        min-height: 72px;
        resize: vertical;
      }
      #${TWITCH_SETTINGS_ID} .ao-dialog-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: flex-end;
        margin-top: 16px;
      }
      #${TWITCH_SETTINGS_ID} button {
        background: #00bc8c;
        color: #fff;
        border: none;
        padding: 6px 12px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
      }
      #${TWITCH_SETTINGS_ID} button.ao-secondary {
        background: #555;
      }
      #${TWITCH_SETTINGS_ID} button.ao-pick-rule-move {
        width: auto;
        min-width: 28px;
        padding: 2px 6px;
        margin: 0;
      }
      #${TWITCH_SETTINGS_ID} button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      #${TOAST_ID} {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 10003;
        max-width: min(420px, 92vw);
        background: #1a1a1a;
        color: #fff;
        border: 1px solid #00bc8c;
        border-radius: 8px;
        padding: 10px 16px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
      }
      #${TOAST_ID}[hidden] {
        display: none !important;
      }
      .ao-working-toast {
        position: fixed;
        left: 50%;
        transform: translateX(-50%);
        z-index: 10003;
        display: flex;
        align-items: center;
        gap: 10px;
        max-width: min(440px, 92vw);
        background: #1a1a1a;
        color: #fff;
        border: 1px solid #00bc8c;
        border-radius: 8px;
        padding: 10px 16px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
      }
      .ao-working-toast[data-kind="watch"] {
        bottom: 24px;
      }
      .ao-working-toast[data-kind="read"] {
        bottom: 72px;
      }
      .ao-working-toast[data-kind="react"] {
        bottom: 120px;
      }
      .ao-working-toast__spin {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
        border: 2px solid rgba(0, 188, 140, 0.25);
        border-top-color: #00bc8c;
        border-radius: 50%;
        animation: ao-working-spin 0.8s linear infinite;
      }
      @keyframes ao-working-spin {
        to {
          transform: rotate(360deg);
        }
      }
      #${ARTIFACT_TIP_ID} {
        position: fixed;
        z-index: 10004;
        max-width: min(280px, 92vw);
        background: #1a1a1a;
        color: #fff;
        border: 1px solid #00bc8c;
        border-radius: 8px;
        padding: 10px 12px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 13px;
        line-height: 1.4;
        pointer-events: none;
      }
      #${ARTIFACT_TIP_ID}[hidden] {
        display: none !important;
      }
      #${ARTIFACT_TIP_ID} .ao-artifact-tip-name {
        color: #00bc8c;
        font-weight: 700;
        margin: 0 0 4px;
      }
      #${ARTIFACT_TIP_ID} .ao-artifact-tip-meta {
        color: #aaa;
        font-size: 0.92em;
        margin: 0 0 6px;
      }
      #${ARTIFACT_TIP_ID} .ao-artifact-tip-effect {
        color: #fff;
        font-weight: 600;
      }
      #${ARTIFACT_TIP_ID} .ao-artifact-tip-detail,
      #${ARTIFACT_TIP_ID} .ao-artifact-tip-set {
        color: #ccc;
        font-size: 0.92em;
        margin-top: 4px;
      }
      #ao-twitch-page-auth {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        padding: 4px 0 10px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 13px;
        width: 100%;
        box-sizing: border-box;
        color: #ccc;
      }
      #ao-twitch-page-auth .ao-twitch-auth-compact {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        max-width: 100%;
      }
      #ao-twitch-page-auth .ao-twitch-auth-identity {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        padding: 3px 6px 3px 10px;
        border: 1px solid #3a3a3a;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.28);
        color: #c8c8c8;
      }
      #ao-twitch-page-auth .ao-twitch-auth-identity[hidden] {
        display: none !important;
      }
      #ao-twitch-page-auth #ao-twitch-auth-status {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 12em;
        color: #c8c8c8;
      }
      #ao-twitch-page-auth #ao-twitch-auth-status.ao-muted {
        color: #888;
      }
      #ao-twitch-page-auth button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin: 0;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-family: inherit;
        font-size: 12px;
        line-height: 1.2;
        color: #fff !important;
        background: #555;
        padding: 5px 10px;
      }
      #ao-twitch-page-auth button.ao-twitch-auth-icon {
        width: 24px;
        height: 24px;
        padding: 0;
        border-radius: 999px;
        background: transparent;
        color: #9ad8c4 !important;
        font-size: 14px;
      }
      #ao-twitch-page-auth button.ao-twitch-auth-icon:hover:not(:disabled) {
        background: rgba(0, 188, 140, 0.18);
        color: #00bc8c !important;
      }
      #ao-twitch-page-auth #ao-twitch-settings {
        width: 32px;
        height: 32px;
        color: #bbb !important;
      }
      #ao-twitch-page-auth #ao-twitch-settings svg {
        display: block;
        flex-shrink: 0;
      }
      #ao-twitch-page-auth #ao-twitch-settings:hover:not(:disabled) {
        color: #00bc8c !important;
      }
      #ao-twitch-page-auth button.ao-twitch-auth-btn {
        background: #444;
      }
      #ao-twitch-page-auth button.ao-twitch-auth-btn:hover:not(:disabled) {
        background: #555;
      }
      #ao-twitch-page-auth button[hidden] {
        display: none !important;
      }
      #ao-twitch-page-auth button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
  `;
	}
	function ensureOptimizerStyles() {
		let style = document.querySelector(`#${STYLE_ID$1}`);
		if (!style) {
			style = document.createElement("style");
			style.id = STYLE_ID$1;
			(documentHead() ?? document.documentElement).append(style);
		}
		style.textContent = buildOptimizerCss();
	}
	function applyOpaqueModalChrome(modal) {
		const paint = [
			...MODAL_LAYOUT,
			["background", "transparent"],
			["opacity", "1"]
		];
		for (const [property, value] of paint) modal.style.setProperty(property, value, "important");
	}
	function applyOpaqueBackdropChrome(backdrop) {
		const paint = [
			...BACKDROP_LAYOUT,
			["background-color", "rgba(0, 0, 0, 0.85)"],
			["opacity", "1"]
		];
		for (const [property, value] of paint) backdrop.style.setProperty(property, value, "important");
	}
	function buildPanelShadowCss(variant) {
		return `
    ${variant === "modal" ? `
    :host {
      display: none;
      ${cssDeclarations(MODAL_LAYOUT)}
      box-sizing: border-box;
    }
  ` : `
    :host {
      display: block;
      margin: 0;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
    }
  `}
    .ao-panel,
    .ao-panel * {
      text-decoration: none !important;
      text-decoration-line: none !important;
      -webkit-text-fill-color: unset !important;
      text-transform: none !important;
      letter-spacing: normal !important;
      text-shadow: none !important;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif !important;
      box-sizing: border-box;
    }
    .ao-panel {
      display: block;
      background: #1a1a1a;
      color: #fff;
      padding: ${variant === "modal" ? "20px" : "16px"};
      border-radius: 8px;
      border: 1px solid ${variant === "modal" ? "#444" : "#00bc8c"};
      box-shadow: ${variant === "modal" ? "0 12px 40px rgba(0, 0, 0, 0.85)" : "0 0 10px rgba(0, 188, 140, 0.25)"};
      font-size: 14px;
      line-height: 1.4;
      width: 100%;
    }
    .ao-panel > * {
      display: block;
      width: 100%;
    }
    .ao-title {
      color: #fff !important;
      font-size: 1.4em !important;
      font-weight: bold !important;
      margin: 0 0 12px !important;
    }
    .ao-heading {
      color: #00bc8c !important;
      font-size: 1.05em !important;
      font-weight: bold !important;
      margin: 14px 0 8px !important;
    }
    .ao-heading:first-child {
      margin-top: 0 !important;
    }
    .ao-row {
      display: block;
      margin: 6px 0 6px 8px;
      color: #fff !important;
      line-height: 1.4;
    }
    .ao-panel .ao-artifact-tip {
      border-bottom: 1px dotted #00bc8c;
      cursor: help;
    }
    .ao-muted {
      color: #aaa !important;
      font-size: 0.9em !important;
    }
    .ao-credit {
      margin: 0 0 10px !important;
    }
    .ao-note {
      display: block;
      background: #2a2a2a;
      border-left: 3px solid #00bc8c;
      padding: 8px 10px;
      margin: 8px 0;
      color: #eee !important;
    }
    .ao-note > div + div {
      margin-top: 4px;
    }
    .ao-note-actions {
      margin-top: 8px;
    }
    .ao-status-details {
      margin: 8px 0 4px;
    }
    .ao-status-details summary {
      cursor: pointer;
      user-select: none;
    }
    .ao-status-details[open] summary {
      margin-bottom: 6px;
    }
    .ao-text-link {
      color: #00bc8c !important;
      text-decoration: underline !important;
      text-decoration-line: underline !important;
      cursor: pointer;
    }
    .ao-actions {
      display: flex !important;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
      width: 100%;
    }
    .ao-actions-sep {
      width: 1px;
      align-self: stretch;
      min-height: 28px;
      background: #555;
      margin: 0 4px;
    }
    .ao-todo-list {
      display: block;
      margin: 0 0 4px;
      padding: 0;
      list-style: none;
      width: 100%;
    }
    #ao-achievements {
      display: block;
      margin: 12px 0 4px;
      width: 100%;
    }
    .ao-achievements-block {
      display: block;
      margin: 0 0 4px;
      width: 100%;
    }
    .ao-achievements-block .ao-notify {
      margin-bottom: 8px;
    }
    .ao-notify > .ao-switch + .ao-switch {
      margin-top: 10px;
    }
    .ao-divider {
      display: block;
      border: 0;
      border-top: 1px solid #444;
      margin: 14px 0;
      width: 100%;
    }
    .ao-todo-item {
      display: flex;
      gap: 6px;
      margin: 6px 0;
      line-height: 1.45;
      color: #eee !important;
      align-items: flex-start;
    }
    .ao-todo-index {
      color: #00bc8c !important;
      font-weight: 600;
      flex: 0 0 auto;
      padding-top: 1px;
    }
    .ao-todo-item > .ao-upgrade-btn,
    .ao-todo-item > .ao-equip-btn,
    .ao-todo-item > .ao-claim-btn,
    .ao-todo-item > .ao-start-bp-btn,
    .ao-todo-item > .ao-twitch-btn {
      flex: 0 0 auto;
      padding: 4px 10px;
      font-size: 13px !important;
    }
    .ao-row .ao-upgrade-btn {
      margin-left: 8px;
    }
    .ao-todo-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .ao-todo-headline {
      display: block;
      font-weight: 600;
    }
    .ao-todo-loadout {
      display: block;
      color: #fff !important;
      margin: 2px 0 2px;
    }
    .ao-todo-reasons {
      display: block;
      margin: 4px 0 0;
      padding: 0 0 0 1.1em;
      list-style: disc;
      color: #ccc !important;
    }
    .ao-todo-reasons > li {
      display: list-item;
      margin: 2px 0;
    }
    .ao-todo-reason-text {
      display: block;
    }
    .ao-todo-reason-detail {
      display: block;
      margin-top: 1px;
      color: #aaa !important;
      font-size: 0.92em;
    }
    .ao-rank-trace .ao-trace-list {
      margin-top: 6px;
    }
    .ao-trace-item {
      display: flex;
      gap: 6px;
      margin: 4px 0;
      line-height: 1.4;
      color: #ccc !important;
      align-items: flex-start;
    }
    .ao-trace-item .ao-todo-headline {
      font-weight: 500;
      color: #ddd !important;
    }
    .ao-todo-muted {
      color: #aaa !important;
    }
    .ao-todo-warn {
      color: #f0c674 !important;
    }
    .ao-caution {
      display: block;
      margin: 0 0 10px;
      padding: 8px 10px;
      border: 1px solid #f0c674;
      border-radius: 6px;
      background: rgba(240, 198, 116, 0.12);
      color: #f0c674 !important;
    }
    .ao-caution .ao-todo-headline {
      font-weight: 700;
    }
    .ao-caution .ao-todo-reasons {
      color: #e6d5a3 !important;
      padding-left: 1.1em;
    }
    button {
      display: inline-block;
      width: auto;
      background: #00bc8c;
      color: #fff !important;
      border: none;
      padding: 6px 12px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px !important;
    }
    button[hidden] {
      display: none !important;
    }
    button.ao-secondary {
      background: #555;
    }
    .ao-twitch-auth-row,
    .ao-twitch-auth-compact {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .ao-twitch-auth-identity {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      padding: 3px 6px 3px 10px;
      border: 1px solid #3a3a3a;
      border-radius: 999px;
      background: rgba(0, 0, 0, 0.28);
      color: #c8c8c8 !important;
    }
    .ao-twitch-auth-identity[hidden] {
      display: none !important;
    }
    .ao-twitch-auth-identity-wide {
      flex: 1 1 auto;
      padding: 6px 12px;
      font-size: 13px !important;
      font-weight: 600;
    }
    .ao-twitch-auth-identity #ao-twitch-auth-status {
      color: inherit !important;
    }
    .ao-twitch-auth-identity #ao-twitch-auth-status.ao-twitch-auth-connected {
      color: #9ad8c4 !important;
    }
    .ao-twitch-auth-identity #ao-twitch-auth-status.ao-twitch-auth-disconnected {
      color: #f0c674 !important;
    }
    .ao-twitch-auth-settings {
      margin: 4px 0 10px;
    }
    button.ao-twitch-auth-icon {
      width: 24px;
      height: 24px;
      padding: 0;
      margin: 0;
      border-radius: 999px;
      background: transparent;
      color: #9ad8c4 !important;
      font-size: 14px;
      line-height: 1;
    }
    button.ao-twitch-auth-icon:hover:not(:disabled) {
      background: rgba(0, 188, 140, 0.18);
      color: #00bc8c !important;
    }
    button#ao-twitch-settings {
      width: 32px;
      height: 32px;
      color: #bbb !important;
    }
    button#ao-twitch-settings svg {
      display: block;
      flex-shrink: 0;
    }
    button#ao-twitch-settings:hover:not(:disabled) {
      color: #00bc8c !important;
    }
    button.ao-twitch-auth-btn {
      padding: 5px 10px;
      font-size: 12px !important;
    }
    button.ao-loadout-preview {
      white-space: normal;
      text-align: left;
      max-width: 100%;
    }
    button.ao-danger {
      background: #e74c3c;
    }
    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    label.ao-toggle {
      display: block;
      margin: 4px 0 4px 8px;
      color: #fff !important;
    }
    input[type="number"],
    input[type="text"],
    select,
    textarea.ao-textarea {
      width: 90px;
      margin-left: 6px;
      padding: 2px 4px;
      background: #2a2a2a;
      color: #fff !important;
      border: 1px solid #555;
      border-radius: 3px;
      caret-color: #fff;
      font-size: 14px !important;
    }
    textarea.ao-textarea {
      display: block;
      width: calc(100% - 8px);
      min-height: 72px;
      margin: 6px 0 6px 8px;
      resize: vertical;
    }
    .ao-pick-rules {
      list-style: none;
      margin: 6px 0 6px 8px;
      padding: 0;
    }
    .ao-pick-rule {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 4px 0;
      color: #fff !important;
    }
    .ao-pick-rule-label {
      flex: 1;
      min-width: 0;
    }
    button.ao-pick-rule-move {
      width: auto;
      min-width: 28px;
      padding: 2px 6px;
      margin: 0;
    }
    #ao-twitch-title-pattern {
      display: block;
      width: calc(100% - 8px);
      margin: 6px 0 6px 8px;
    }
    select {
      width: auto;
      min-width: 120px;
    }
    input[type="checkbox"] {
      margin-right: 6px;
      accent-color: #00bc8c;
    }
    .ao-notify {
      display: block;
      margin: 0 0 12px;
      padding: 10px 12px;
      background: #222;
      border: 1px solid #333;
      border-radius: 8px;
    }
    .ao-switch {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      margin: 0;
      cursor: pointer;
      color: #fff !important;
    }
    .ao-switch-copy {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .ao-switch-title {
      font-weight: 600;
      color: #fff !important;
    }
    .ao-switch-hint {
      color: #aaa !important;
      font-size: 0.88em !important;
      line-height: 1.4;
    }
    .ao-switch-input {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .ao-switch-track {
      position: relative;
      flex: 0 0 auto;
      width: 44px;
      height: 24px;
      border-radius: 999px;
      background: #3a3a3a;
      box-shadow: inset 0 0 0 1px #555;
      transition: background 0.16s ease, box-shadow 0.16s ease;
    }
    .ao-switch-knob {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
      transition: transform 0.16s ease;
    }
    .ao-switch-input:checked + .ao-switch-track {
      background: #00bc8c;
      box-shadow: inset 0 0 0 1px #00bc8c;
    }
    .ao-switch-input:checked + .ao-switch-track .ao-switch-knob {
      transform: translateX(20px);
    }
    .ao-switch-input:focus-visible + .ao-switch-track {
      outline: 2px solid #00bc8c;
      outline-offset: 3px;
    }
    .ao-notify-types,
    .ao-account-action-subs {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid #333;
    }
    .ao-notify-types[data-off],
    .ao-account-action-subs[data-off] {
      opacity: 0.45;
      pointer-events: none;
    }
    .ao-body {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 10px;
      padding: 12px 12px 12px 14px;
      border-left: 2px solid #00bc8c55;
      border-top: 1px solid #333;
    }
    .ao-body--off {
      opacity: 0.45;
      pointer-events: none;
    }
    .ao-ach-sub {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 6px;
      padding: 10px 10px 2px 14px;
      border-left: 2px solid #00bc8c44;
      border-top: 1px solid #333;
    }
    /* Master off: muted look only — category toggles stay clickable settings. */
    .ao-ach-sub--off {
      opacity: 0.75;
      border-left-color: #444;
    }
    .ao-switch-sm .ao-switch-title {
      font-weight: 500;
      font-size: 0.92em !important;
    }
    .ao-switch-sm .ao-switch-hint {
      font-size: 0.8em !important;
    }
    .ao-switch-sm .ao-switch-track {
      width: 36px;
      height: 20px;
    }
    .ao-switch-sm .ao-switch-knob {
      width: 16px;
      height: 16px;
    }
    .ao-switch-sm .ao-switch-input:checked + .ao-switch-track .ao-switch-knob {
      transform: translateX(16px);
    }
    details {
      display: block;
      width: 100%;
    }
    details.ao-advanced {
      margin-top: 14px;
      border-top: 1px solid #333;
      padding-top: 10px;
    }
    details.ao-advanced > summary {
      cursor: pointer;
      color: #00bc8c !important;
      font-weight: bold;
      list-style: none;
    }
    details.ao-advanced > summary::-webkit-details-marker {
      display: none;
    }
    details.ao-advanced > summary::before {
      content: '▸ ';
    }
    details.ao-advanced[open] > summary::before {
      content: '▾ ';
    }
    details > summary {
      color: #aaa !important;
      cursor: pointer;
    }
    .ao-hydrate {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 10px;
      padding: 8px 10px;
      background: #222;
      border: 1px solid #00bc8c55;
      border-radius: 4px;
      color: #ccc !important;
      font-size: 0.92em !important;
    }
    .ao-spinner {
      width: 14px;
      height: 14px;
      border: 2px solid #00bc8c44;
      border-top-color: #00bc8c;
      border-radius: 50%;
      animation: ao-spin 0.7s linear infinite;
      flex: 0 0 auto;
    }
    .ao-skel {
      display: block;
      height: 12px;
      margin: 8px 0;
      border-radius: 4px;
      background: linear-gradient(90deg, #2a2a2a 25%, #333 37%, #2a2a2a 63%);
      background-size: 400% 100%;
      animation: ao-skel 1.2s ease-in-out infinite;
    }
    @keyframes ao-spin {
      to {
        transform: rotate(360deg);
      }
    }
    @keyframes ao-skel {
      0% {
        background-position: 100% 0;
      }
      100% {
        background-position: 0 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .ao-spinner,
      .ao-skel {
        animation: none;
      }
      .ao-switch-track,
      .ao-switch-knob {
        transition: none;
      }
    }
  `;
	}
	function buildModalShadowCss() {
		return buildPanelShadowCss("modal");
	}
	function buildInlineShadowCss() {
		return buildPanelShadowCss("inline");
	}
	function onDialogKeydown(event) {
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopImmediatePropagation();
			closeAoDialog(dialogState.doesEscapeConfirm === true);
			return;
		}
		if (event.key !== "Enter") return;
		event.preventDefault();
		event.stopImmediatePropagation();
		closeAoDialog(true);
	}
	function closeAoDialog(isConfirmed) {
		if (dialogState.keyListener) {
			document.removeEventListener("keydown", dialogState.keyListener, { capture: true });
			delete dialogState.keyListener;
		}
		const resolve = dialogState.resolve;
		delete dialogState.resolve;
		delete dialogState.doesEscapeConfirm;
		document.querySelector(`#${DIALOG_ID}`)?.remove();
		resolve?.(isConfirmed);
	}
	function renderDialogDetailBox(box) {
		if (!box || box.lines.length === 0) return "";
		return `<div class="ao-dialog-box">${box.title ? `<div class="ao-dialog-box-title">${escapeHtml(box.title)}</div>` : ""}${box.lines.map((line) => `<div class="ao-dialog-box-line">${escapeHtml(line)}</div>`).join("")}</div>`;
	}
	function didAcceptAoDialog(options) {
		ensureOptimizerStyles();
		closeAoDialog(false);
		const root = document.createElement("div");
		root.id = DIALOG_ID;
		root.setAttribute("role", "dialog");
		root.setAttribute("aria-modal", "true");
		const title = options.title ?? "Artifact Optimizer";
		root.setAttribute("aria-label", title);
		const cancelButton = options.cancelLabel ? `<button type="button" class="ao-secondary" data-ao-dialog="cancel">${escapeHtml(options.cancelLabel)}</button>` : "";
		const confirmClass = options.isDanger === true ? "ao-danger" : "";
		const afterMessage = options.afterMessage ? `<div class="ao-dialog-message">${escapeHtml(options.afterMessage)}</div>` : "";
		root.innerHTML = `
    <div class="ao-dialog-scrim" data-ao-dialog="cancel"></div>
    <div class="ao-dialog">
      <div class="ao-dialog-title">${escapeHtml(title)}</div>
      <div class="ao-dialog-message">${escapeHtml(options.message)}</div>
      ${renderDialogDetailBox(options.detailBox)}
      ${afterMessage}
      <div class="ao-dialog-actions">
        ${cancelButton}
        <button type="button" class="${confirmClass}" data-ao-dialog="ok">${escapeHtml(options.confirmLabel ?? "OK")}</button>
      </div>
    </div>
  `;
		return new Promise((resolve) => {
			dialogState.resolve = resolve;
			root.addEventListener("click", (event) => {
				const target = event.target;
				if (!(target instanceof HTMLElement)) return;
				const actionElement = target.closest("[data-ao-dialog]");
				if (!(actionElement instanceof HTMLElement)) return;
				const action = actionElement.dataset.aoDialog;
				if (action === "ok") {
					closeAoDialog(true);
					return;
				}
				if (action === "cancel") closeAoDialog(!options.cancelLabel);
			});
			dialogState.doesEscapeConfirm = !options.cancelLabel;
			dialogState.keyListener = onDialogKeydown;
			document.addEventListener("keydown", onDialogKeydown, { capture: true });
			document.body.append(root);
			root.querySelector("[data-ao-dialog=\"ok\"]")?.focus();
		});
	}
	async function showAoAlert(message, title) {
		await didAcceptAoDialog({
			message,
			...title && { title },
			confirmLabel: "OK"
		});
	}
	async function didConfirmAoDialog(message, options = {}) {
		return didAcceptAoDialog({
			message,
			cancelLabel: "Cancel",
			confirmLabel: options.confirmLabel ?? "Confirm",
			...options.title && { title: options.title },
			...options.isDanger === true && { isDanger: true },
			...options.detailBox && { detailBox: options.detailBox },
			...options.afterMessage && { afterMessage: options.afterMessage }
		});
	}
	function showAoToast(message) {
		const host = document.querySelector("body");
		if (!host) {
			console.log("[AWA Toolkit]", message);
			return;
		}
		ensureOptimizerStyles();
		document.querySelector(`#${TOAST_ID}`)?.remove();
		const toast = document.createElement("div");
		toast.id = TOAST_ID;
		toast.setAttribute("role", "status");
		toast.textContent = message;
		host.append(toast);
		setTimeout(() => {
			toast.remove();
		}, TOAST_MS);
	}
	function workingToastElementId(kind) {
		return `${WORKING_TOAST_ID}-${kind}`;
	}
	function showAoWorkingToast(kind, message) {
		const host = document.querySelector("body");
		if (!host) {
			console.log("[AWA Toolkit]", message);
			return;
		}
		ensureOptimizerStyles();
		const id = workingToastElementId(kind);
		let toast = document.querySelector(`#${CSS.escape(id)}`);
		if (!toast) {
			toast = document.createElement("div");
			toast.id = id;
			toast.className = "ao-working-toast";
			toast.dataset.kind = kind;
			toast.setAttribute("role", "status");
			toast.setAttribute("aria-live", "polite");
			const spin = document.createElement("span");
			spin.className = "ao-working-toast__spin";
			spin.setAttribute("aria-hidden", "true");
			const text = document.createElement("span");
			text.className = "ao-working-toast__text";
			toast.append(spin, text);
			host.append(toast);
		}
		const text = toast.querySelector(".ao-working-toast__text");
		if (text) text.textContent = message;
	}
	function hideAoWorkingToast(kind) {
		document.querySelector(`#${CSS.escape(workingToastElementId(kind))}`)?.remove();
	}
	async function didAllowAccountActions() {
		if (areAccountActionsEnabled(await getArtifactSettings())) return true;
		await showAoAlert(ACCOUNT_ACTIONS_OFF_MESSAGE, "Account actions off");
		return false;
	}
	function slug(title) {
		return title.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-").replaceAll(/^-|-$/g, "");
	}
	function define(title, category, options) {
		const definition = {
			id: slug(title),
			title,
			category,
			group: options.group ?? slug(title),
			rank: options.rank ?? 1,
			hint: options.hint,
			kind: options.kind ?? "action"
		};
		if (options.aliases) definition.aliases = options.aliases;
		if (options.href) definition.href = options.href;
		if (options.hrefLabel) definition.hrefLabel = options.hrefLabel;
		if (options.automation) definition.automation = options.automation;
		if (options.coveredByActionPlan === true) definition.coveredByActionPlan = true;
		return definition;
	}
	function normalizeAchievementTitle(value) {
		return value.replaceAll(/\s+/g, " ").trim().toLowerCase();
	}
	function matchAchievementInText(text) {
		const haystack = normalizeAchievementTitle(text);
		let best;
		let bestLength = 0;
		for (const achievement of ACHIEVEMENTS) {
			const names = [achievement.title, ...achievement.aliases ?? []];
			for (const name of names) {
				const needle = normalizeAchievementTitle(name);
				if (!(needle.length > bestLength && haystack.includes(needle))) continue;
				best = achievement;
				bestLength = needle.length;
			}
		}
		return best;
	}
	function relayPostContentForNumber(postNumber) {
		return `${RELAY_POST_CONTENT} #${String(postNumber)}`;
	}
	function relayDeleteTokenPath(postId) {
		return `/relay/posts/delete-token/${postId}?_=${String(Date.now())}`;
	}
	function relayDeletePath(postId) {
		return `/relay/posts/delete/${postId}`;
	}
	function relayPostPath(postId) {
		return `/relay/${postId}`;
	}
	function parseRelayPostIdFromUrl(url) {
		return /\/relay\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(url)?.[1];
	}
	function parseRelayPostIdFromHtml(html) {
		const fromPath = parseRelayPostIdFromUrl(html);
		if (fromPath) return fromPath;
		return RELAY_POST_UUID.exec(html)?.[0];
	}
	function scrapeRelayCreateForm(document_) {
		const form = document_.querySelector(`form[action*="/relay/posts/create"]`) ?? document_.querySelector("form[action$=\"/relay/posts/create\"]");
		if (!form) return;
		const token = form.querySelector("input[name=\"post[_token]\"]")?.value.trim();
		if (!token) return;
		const tagValue = form.querySelector("[name=\"post[tag]\"]")?.value.trim();
		const tag = tagValue && tagValue.length > 0 ? tagValue : "7";
		const actionAttribute = form.getAttribute("action")?.trim();
		return {
			action: actionAttribute && actionAttribute.length > 0 ? actionAttribute : RELAY_CREATE_PATH,
			token,
			tag
		};
	}
	function buildRelayCreateFormData(form, content) {
		const body = new FormData();
		body.set("post[content]", content);
		body.set("post[announcementTitle]", "");
		body.set("post[embedUrl]", "");
		body.set("post[images][0][image][fileObject]", new File([], ""));
		body.set("post[images][0][imageAlt]", "");
		body.set("post[tag]", form.tag);
		body.set("post[_token]", form.token);
		return body;
	}
	function tokenFromRecord(record) {
		for (const key of [
			"_token",
			"token",
			"csrf",
			"csrfToken",
			"csrf_token"
		]) {
			const value = record[key];
			if (typeof value === "string" && value.trim().length > 0) return value.trim();
		}
	}
	function tokenFromHtmlOrBare(trimmed) {
		const inputMatch = /name=["']_token["'][^>]*value=["']([^"']+)["']/i.exec(trimmed) ?? /value=["']([^"']+)["'][^>]*name=["']_token["']/i.exec(trimmed);
		if (inputMatch?.[1]) return inputMatch[1];
		if (!trimmed.includes("<") && trimmed.length > 8) return trimmed;
	}
	function tokenFromParsedJson(parsed) {
		if (typeof parsed !== "object" || !parsed) return;
		const record = parsed;
		const direct = tokenFromRecord(record);
		if (direct) return direct;
		if (typeof record.data === "object" && record.data) return tokenFromRecord(record.data);
	}
	function tokenFromStringPayload(payload) {
		const trimmed = payload.trim();
		if (trimmed.length === 0) return;
		if (trimmed.startsWith("{") || trimmed.startsWith("[")) try {
			const fromJson = tokenFromParsedJson(JSON.parse(trimmed));
			if (fromJson) return fromJson;
		} catch {}
		return tokenFromHtmlOrBare(trimmed);
	}
	function parseDeleteToken(payload) {
		if (typeof payload === "string") return tokenFromStringPayload(payload);
		return tokenFromParsedJson(payload);
	}
	async function fetchRelayCreateForm(fetchImpl = fetch) {
		const response = await fetchImpl(RELAY_PATH, { headers: { Accept: "text/html" } });
		if (!response.ok) {
			console.warn("[Achievements] relay create form fetch failed", response.status);
			return;
		}
		return scrapeRelayCreateForm(new DOMParser().parseFromString(await response.text(), "text/html"));
	}
	function parseRelayPostIdFromCreateResponse(options) {
		const fromLocation = options.locationHeader === void 0 ? void 0 : parseRelayPostIdFromUrl(options.locationHeader);
		if (fromLocation) return fromLocation;
		const fromUrl = parseRelayPostIdFromUrl(options.url);
		if (fromUrl) return fromUrl;
		if (/\/relay\/[0-9a-f-]{36}/i.test(options.url)) return parseRelayPostIdFromHtml(options.html);
	}
	async function createRelayPost(form, content = RELAY_POST_CONTENT, fetchImpl = fetch) {
		const response = await fetchImpl(form.action, {
			method: "POST",
			headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
			body: buildRelayCreateFormData(form, content)
		});
		const html = await response.text();
		const locationHeader = response.headers.get("Location") ?? void 0;
		const postId = parseRelayPostIdFromCreateResponse({
			url: response.url,
			html,
			...locationHeader !== void 0 && { locationHeader }
		});
		if (!postId) {
			if (/\/relay\/my-feed/i.test(response.url)) throw new RelayCreateRateLimitedError(`createRelayPost rate-limited (status ${String(response.status)}, url ${response.url})`);
			throw new Error(`createRelayPost: missing post id (status ${String(response.status)}, url ${response.url})`);
		}
		console.log("[Achievements] relay created", { postId });
		return postId;
	}
	async function fetchRelayDeleteToken(postId, fetchImpl = fetch) {
		const response = await fetchImpl(relayDeleteTokenPath(postId), {
			method: "GET",
			headers: {
				Accept: "application/json, text/javascript, */*; q=0.01",
				"X-Requested-With": "XMLHttpRequest"
			}
		});
		const text = await response.text();
		if (!response.ok) throw new Error(`delete-token failed: ${String(response.status)} ${text.slice(0, 120)}`);
		const token = parseDeleteToken(text);
		if (!token) throw new Error(`delete-token: could not parse _token (${text.slice(0, 160)})`);
		console.log("[Achievements] relay delete-token ok", { postId });
		return token;
	}
	async function deleteRelayPost(postId, token, fetchImpl = fetch) {
		const body = new URLSearchParams({ _token: token });
		const response = await fetchImpl(relayDeletePath(postId), {
			method: "POST",
			headers: {
				Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
				"Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
			},
			body,
			redirect: "manual"
		});
		if (response.ok || response.status === 0 || response.status >= 300 && response.status < 400) {
			console.log("[Achievements] relay delete posted", {
				postId,
				status: response.status
			});
			return;
		}
		let detail = "";
		try {
			detail = (await response.text()).slice(0, 120);
		} catch {}
		throw new Error(`delete failed: ${String(response.status)} ${detail}`);
	}
	function doesRelayPostExistInHtml(html, postId) {
		const needle = postId.toLowerCase();
		const haystack = html.toLowerCase();
		if (haystack.includes(`data-post-id="${needle}"`)) return true;
		if (haystack.includes(`data-post-id='${needle}'`)) return true;
		return haystack.includes(`/relay/${needle}`);
	}
	async function doesRelayPostStillExist(postId, fetchImpl = fetch) {
		const response = await fetchImpl(relayPostPath(postId), { headers: { Accept: "text/html" } });
		if (response.status === 404) return false;
		if (!response.ok) return true;
		if (!response.url.toLowerCase().includes(postId.toLowerCase())) return false;
		return doesRelayPostExistInHtml(await response.text(), postId);
	}
	async function deleteRelayPostAndVerify(postId, options = {}) {
		const fetchImpl = options.fetchImpl ?? fetch;
		if (!(options.shouldForceDelete === true) && !await doesRelayPostStillExist(postId, fetchImpl)) {
			console.log("[Achievements] relay already gone before delete", { postId });
			return { isGone: true };
		}
		const delayMs = options.delayMs ?? 7e3;
		const delay = options.delay ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
		const token = await fetchRelayDeleteToken(postId, fetchImpl);
		await delay(delayMs);
		await deleteRelayPost(postId, token, fetchImpl);
		await delay(delayMs);
		const doesStillExist = await doesRelayPostStillExist(postId, fetchImpl);
		console.log("[Achievements] relay delete verify", {
			postId,
			isGone: !doesStillExist
		});
		return { isGone: !doesStillExist };
	}
	function relayPostsUserPath(userId) {
		return `/relay/posts/user/${String(userId)}`;
	}
	function memberProfilePath(username) {
		return `/member/${encodeURIComponent(username)}`;
	}
	function countRelayPostsFromDocument(document_) {
		const ids = new Set();
		for (const card of document_.querySelectorAll(".relay__post-card[data-post-id]")) {
			const id = card.getAttribute("data-post-id")?.trim();
			if (id) ids.add(id);
		}
		return ids.size;
	}
	function readRelayUserIdFromDocument(document_) {
		for (const link of document_.querySelectorAll("a[href*=\"/relay/posts/user/\"]")) {
			const match = /\/relay\/posts\/user\/(\d+)/i.exec(link.getAttribute("href") ?? "");
			if (!match?.[1]) continue;
			const parsed = Number(match[1]);
			if (Number.isFinite(parsed)) return parsed;
		}
	}
	function relayPostTargetForId(id) {
		return RELAY_POST_THRESHOLDS.find((row) => row.id === id)?.count;
	}
	function highestRelayPostThreshold() {
		let max = 0;
		for (const row of RELAY_POST_THRESHOLDS) max = Math.max(max, row.count);
		return max;
	}
	function relayPostCountFloorFromItems(items) {
		let floor = 0;
		for (const row of RELAY_POST_THRESHOLDS) if (items[row.id]?.isEarned === true) floor = Math.max(floor, row.count);
		return floor;
	}
	function effectiveRelayPostCount(scrapedCount, items, creditedCount = 0) {
		const floor = relayPostCountFloorFromItems(items);
		const live = scrapedCount ?? 0;
		const count = Math.max(live, floor, creditedCount);
		return {
			count,
			isEstimate: scrapedCount === void 0 || count > live
		};
	}
	function isRelayPostTargetReached(scrapedCount, items, creditedCount = 0) {
		const target = highestRelayPostThreshold();
		const highest = RELAY_POST_THRESHOLDS.find((row) => row.count === target);
		if (highest && items[highest.id]?.isEarned === true) return true;
		return effectiveRelayPostCount(scrapedCount, items, creditedCount).count >= target;
	}
	function applyRelayPostCountToItems(items, postCount) {
		const next = { ...items };
		for (const row of RELAY_POST_THRESHOLDS) {
			const isEarnedByCount = postCount >= row.count;
			if (next[row.id]?.isEarned === true) continue;
			const definition = ACHIEVEMENTS.find((achievement) => achievement.id === row.id);
			next[row.id] = {
				id: row.id,
				title: definition?.title ?? row.title,
				isEarned: isEarnedByCount
			};
		}
		return next;
	}
	function withRelayPostCount(snapshot, postCount, userId) {
		const credited = Math.max(snapshot.relayPostCreditedCount ?? 0, postCount, relayPostCountFloorFromItems(snapshot.items));
		const items = applyRelayPostCountToItems(snapshot.items, credited);
		const earnedKnown = Object.values(items).filter((item) => item.isEarned).length;
		const result = {
			...snapshot,
			items,
			relayPostCount: postCount,
			relayPostCreditedCount: credited,
			earnedCount: Math.max(snapshot.earnedCount, earnedKnown)
		};
		if (userId !== void 0) result.userId = userId;
		else if (snapshot.userId !== void 0) result.userId = snapshot.userId;
		return result;
	}
	function withRelayPostCreditedCount(snapshot, creditedCount) {
		const credited = Math.max(snapshot.relayPostCreditedCount ?? 0, creditedCount, relayPostCountFloorFromItems(snapshot.items), snapshot.relayPostCount ?? 0);
		const items = applyRelayPostCountToItems(snapshot.items, credited);
		const earnedKnown = Object.values(items).filter((item) => item.isEarned).length;
		return {
			...snapshot,
			items,
			relayPostCreditedCount: credited,
			earnedCount: Math.max(snapshot.earnedCount, earnedKnown)
		};
	}
	function appendVisitedPaths(existing, added, cap = VISIT_PATH_HISTORY_CAP) {
		const seen = new Set();
		const next = [];
		const combined = [...existing ?? [], ...added];
		for (const path of combined) {
			if (!path || seen.has(path)) continue;
			seen.add(path);
			next.push(path);
		}
		if (next.length <= cap) return next;
		return next.slice(next.length - cap);
	}
	function listingPathForKind(kind, page) {
		const base = kind === "watch" ? VIDEOS_PATH : NEWS_PATH;
		const safePage = Number.isFinite(page) && page > 1 ? Math.floor(page) : 1;
		return safePage <= 1 ? base : `${base}?page=${String(safePage)}`;
	}
	function esiListingPathForKind(kind, page) {
		const base = `/esi/featured-tile-data/${kind === "watch" ? "Video" : "News"}`;
		const safePage = Number.isFinite(page) && page > 1 ? Math.floor(page) : 1;
		return safePage <= 1 ? base : `${base}/${String(safePage)}`;
	}
	function normalizeContentPath(raw) {
		if (!raw) return;
		try {
			return new URL(raw, "https://www.alienwarearena.com").pathname || void 0;
		} catch {
			return raw.startsWith("/") ? raw.split("?", 1)[0] : void 0;
		}
	}
	function itemPathsFromEsiPayload(payload, visited, limit) {
		if (!payload || typeof payload !== "object") return {
			paths: [],
			pageItemCount: 0
		};
		const data = payload.data;
		if (!Array.isArray(data)) return {
			paths: [],
			pageItemCount: 0
		};
		const paths = [];
		const seen = new Set();
		for (const entry of data) {
			if (!entry || typeof entry !== "object") continue;
			const record = entry;
			if (typeof record.url !== "string") continue;
			const path = normalizeContentPath(record.url);
			if (!path || seen.has(path) || visited.has(path)) continue;
			seen.add(path);
			paths.push(path);
			if (paths.length >= limit) break;
		}
		return {
			paths,
			pageItemCount: data.length
		};
	}
	function isListingPath(path, kind) {
		if (kind === "watch") return path === "/ucf/Video" || path === "/ucf/Video";
		return path === "/ucf/News" || path === "/ucf/News";
	}
	function itemLinkSelectorList(kind) {
		return (kind === "watch" ? [
			"/ucf/show/",
			"/ucf/Video",
			"/video/"
		] : [
			"/ucf/show/",
			"/ucf/News",
			"/blogs/"
		]).map((href) => `:scope a[href*="${href}"]`).join(", ");
	}
	function shouldSkipItemPath(path, kind, seen, visited) {
		return !path || isListingPath(path, kind) || seen.has(path) || visited.has(path);
	}
	function itemPathsFromListing(document_, kind, visited, limit) {
		const paths = [];
		const seen = new Set();
		const links = [...document_.documentElement.querySelectorAll(itemLinkSelectorList(kind))];
		for (const link of links) {
			const path = link.pathname;
			if (shouldSkipItemPath(path, kind, seen, visited)) continue;
			seen.add(path);
			paths.push(path);
			if (paths.length >= limit) break;
		}
		return paths;
	}
	function pageNumberFromSearch(search) {
		const match = /[?&]page=(\d+)/i.exec(search);
		if (!match) return;
		const page = Number(match[1]);
		return Number.isFinite(page) ? page : void 0;
	}
	function parseListingLink(link) {
		try {
			const url = new URL(link.href, "https://example.invalid");
			return {
				pathname: url.pathname,
				search: url.search
			};
		} catch {
			return;
		}
	}
	function higherPageFromLink(link, kind, currentPage) {
		if (link.rel === "prev") return;
		const parsed = parseListingLink(link);
		if (!parsed || !isListingPath(parsed.pathname, kind)) return;
		const page = pageNumberFromSearch(parsed.search);
		if (page === void 0) return link.rel === "next" && currentPage >= 1 ? currentPage + 1 : void 0;
		return page > currentPage ? page : void 0;
	}
	function nextListingPageFromDocument(document_, kind, currentPage) {
		const candidates = [...document_.documentElement.querySelectorAll(":scope a[rel=\"next\"], :scope .pagination a[href], :scope nav a[href*=\"page=\"], :scope a[href*=\"?page=\"], :scope a[href*=\"&page=\"]")];
		let best;
		for (const link of candidates) {
			const page = higherPageFromLink(link, kind, currentPage);
			if (page === void 0) continue;
			if (link.rel === "next" && pageNumberFromSearch(parseListingLink(link)?.search ?? "") === void 0) return page;
			if (best === void 0 || page < best) best = page;
		}
		return best;
	}
	function selectBatchPaths(document_, kind, visitedPaths, limit) {
		return itemPathsFromListing(document_, kind, new Set(visitedPaths), limit);
	}
	function highestRelayReactThreshold() {
		let max = 0;
		for (const row of RELAY_REACT_THRESHOLDS) max = Math.max(max, row.count);
		return max;
	}
	function relayReactTargetForId(id) {
		return RELAY_REACT_THRESHOLDS.find((row) => row.id === id)?.count;
	}
	function relayReactFeedPath(page) {
		const safePage = Number.isFinite(page) && page > 1 ? Math.floor(page) : 1;
		return `${safePage <= 1 ? "/relay/my-feed" : `/relay/my-feed/all/${String(safePage)}`}?tag=${RELAY_REACT_TAG}`;
	}
	function parseNumericPostId(raw) {
		if (!raw) return;
		const trimmed = raw.trim();
		if (!/^\d+$/.test(trimmed)) return;
		const parsed = Number(trimmed);
		return Number.isFinite(parsed) ? parsed : void 0;
	}
	function scrapeRelayFeedReactionPostIds(document_) {
		const ids = [];
		const seen = new Set();
		for (const button of document_.querySelectorAll("button#pick-emoji[data-post-id], .emoji-picker-container[data-post-id]")) {
			const parsed = parseNumericPostId(button.dataset.postId);
			if (parsed === void 0 || seen.has(parsed)) continue;
			seen.add(parsed);
			ids.push(parsed);
		}
		if (ids.length > 0) return ids;
		for (const link of document_.querySelectorAll("a[data-content-type=\"RelayPost\"][data-content-id]")) {
			const parsed = parseNumericPostId(link.dataset.contentId);
			if (parsed === void 0 || seen.has(parsed)) continue;
			seen.add(parsed);
			ids.push(parsed);
		}
		return ids;
	}
	function appendReactedPostIds(existing, added, cap = 400) {
		return appendVisitedPaths(existing, added.map(String), cap);
	}
	function buildRelayReactionBody(postId) {
		return JSON.stringify({
			postId,
			emoji: RELAY_REACT_EMOJI,
			isLink: 1,
			custom: true
		});
	}
	async function createRelayReaction(postId, fetchImpl = fetch) {
		const response = await fetchImpl(RELAY_REACT_CREATE_PATH, {
			method: "POST",
			credentials: "include",
			headers: {
				Accept: "*/*",
				"Content-Type": "json",
				"X-Requested-With": "XMLHttpRequest"
			},
			body: buildRelayReactionBody(postId)
		});
		if (response.status === 429) return "rateLimited";
		if (response.ok) {
			console.log("[Achievements] relay reaction ok", { postId });
			return "ok";
		}
		if (response.status >= 400 && response.status < 500) {
			console.log("[Achievements] relay reaction skip", {
				postId,
				status: response.status
			});
			return "skip";
		}
		console.warn("[Achievements] relay reaction error", {
			postId,
			status: response.status
		});
		return "error";
	}
	function delayRelayReactStep(ms = RELAY_REACT_DELAY_MS) {
		return new Promise((resolve) => {
			setTimeout(resolve, ms);
		});
	}
	function utcDateString(now = new Date()) {
		return now.toISOString().slice(0, 10);
	}
	function utcMonthString(now = new Date()) {
		return now.toISOString().slice(0, 7);
	}
	function readOptionalString(record, key, options = {}) {
		const value = record[key];
		if (typeof value !== "string") return;
		if (options.requireNonEmpty === true && value.length === 0) return;
		return value;
	}
	function readOptionalFiniteNumber(record, key) {
		const value = record[key];
		return typeof value === "number" && Number.isFinite(value) ? value : void 0;
	}
	function assignOptionalString(target, key, record, options = {}) {
		const value = readOptionalString(record, key, options);
		if (value !== void 0) target[key] = value;
	}
	function assignOptionalNumber(target, key, record) {
		const value = readOptionalFiniteNumber(record, key);
		if (value !== void 0) target[key] = value;
	}
	function assignOptionalStringArray(target, key, record) {
		const value = record[key];
		if (!Array.isArray(value)) return;
		target[key] = value.filter((entry) => typeof entry === "string" && entry.length > 0);
	}
	async function loadAutomationCooldowns() {
		try {
			const raw = await _GM.getValue(COOLDOWNS_KEY);
			if (!raw) return {};
			const parsed = JSON.parse(raw);
			if (typeof parsed !== "object" || !parsed) return {};
			const p = parsed;
			const result = {};
			assignOptionalString(result, "borderRotatedDate", p);
			assignOptionalNumber(result, "borderGalleryId", p);
			assignOptionalString(result, "avatarRotatedDate", p);
			assignOptionalNumber(result, "avatarGalleryId", p);
			assignOptionalString(result, "aboutMeSubmittedMonth", p);
			assignOptionalString(result, "visitPagesDate", p);
			assignOptionalString(result, "watchVideosDate", p);
			assignOptionalString(result, "readArticlesDate", p);
			assignOptionalString(result, "gameVaultDate", p);
			assignOptionalStringArray(result, "watchVisitedPaths", p);
			assignOptionalNumber(result, "watchListingPage", p);
			assignOptionalString(result, "watchVideosCompletedAt", p, { requireNonEmpty: true });
			assignOptionalStringArray(result, "readVisitedPaths", p);
			assignOptionalNumber(result, "readListingPage", p);
			assignOptionalString(result, "readArticlesCompletedAt", p, { requireNonEmpty: true });
			assignOptionalString(result, "relayPendingDeleteId", p, { requireNonEmpty: true });
			assignOptionalString(result, "relayPostsAbortedAt", p, { requireNonEmpty: true });
			assignOptionalString(result, "relayPostsAbortReason", p, { requireNonEmpty: true });
			assignOptionalString(result, "relayLastCreateAt", p, { requireNonEmpty: true });
			assignOptionalStringArray(result, "relayReactedPostIds", p);
			assignOptionalNumber(result, "relayReactListingPage", p);
			assignOptionalString(result, "relayReactionsCompletedAt", p, { requireNonEmpty: true });
			assignOptionalString(result, "relayLastReactAt", p, { requireNonEmpty: true });
			assignOptionalNumber(result, "relayReactCreditedCount", p);
			return result;
		} catch {
			return {};
		}
	}
	async function saveAutomationCooldowns(patch) {
		const existing = await loadAutomationCooldowns();
		await _GM.setValue(COOLDOWNS_KEY, JSON.stringify({
			...existing,
			...patch
		}));
	}
	function isPartialSettings(value) {
		return typeof value === "object" && !!value;
	}
	function mergeAutomations(base, incoming) {
		if (!incoming) return base;
		const next = { ...base };
		for (const key of ACHIEVEMENT_AUTOMATION_KEYS) if (typeof incoming[key] === "boolean") next[key] = incoming[key];
		return next;
	}
	async function getAchievementSettings() {
		const raw = await _GM.getValue(SETTINGS_KEY);
		const settings = {
			runAutomatically: false,
			automations: { ...DEFAULT_AUTOMATIONS }
		};
		if (!raw) return settings;
		try {
			const parsedUnknown = typeof raw === "string" ? JSON.parse(raw) : raw;
			if (!isPartialSettings(parsedUnknown)) return settings;
			if (typeof parsedUnknown.runAutomatically === "boolean") settings.runAutomatically = parsedUnknown.runAutomatically;
			settings.automations = mergeAutomations(settings.automations, parsedUnknown.automations);
		} catch (error) {
			console.error("[Achievements] Error parsing settings:", error);
		}
		return settings;
	}
	async function saveAchievementSettings(patch) {
		const previous = await getAchievementSettings();
		const next = {
			runAutomatically: patch.runAutomatically ?? previous.runAutomatically,
			automations: patch.automations ? {
				...previous.automations,
				...patch.automations
			} : previous.automations
		};
		await _GM.setValue(SETTINGS_KEY, JSON.stringify(next));
		return next;
	}
	function areAchievementAutomationsEnabled(settings) {
		return settings.runAutomatically;
	}
	function isAchievementAutomationEnabled(settings, key) {
		return settings.runAutomatically && settings.automations[key];
	}
	function delay$2(ms) {
		return new Promise((resolve) => {
			setTimeout(resolve, ms);
		});
	}
	function isAchievementsPage(path = location.pathname) {
		return /\/member\/[^/]+\/achievements\/?$/i.test(path);
	}
	function readUsernameFromDocument(document_, pathHint) {
		const fromPage = document_ === document ? readPageUsername() : void 0;
		if (fromPage) return fromPage;
		const pathMatch = /\/member\/([^/]+)\//i.exec(pathHint ?? location.pathname);
		if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]);
		const link = document_.querySelector("a[href*=\"/member/\"][href$=\"/artifacts\"], a[href*=\"/member/\"][href$=\"/achievements\"]");
		const hrefMatch = /\/member\/([^/]+)\//i.exec(link?.getAttribute("href") ?? "");
		return hrefMatch?.[1] ? decodeURIComponent(hrefMatch[1]) : void 0;
	}
	function resolveAchievementsUrl(username) {
		let live;
		try {
			live = readUsernameFromDocument(document);
		} catch {}
		const name = live ?? username;
		return name ? `/member/${encodeURIComponent(name)}/achievements` : void 0;
	}
	function emptySnapshot(username) {
		return {
			scrapedAt: new Date(0).toISOString(),
			username,
			earnedCount: 0,
			totalCount: 0,
			items: {}
		};
	}
	function trailingNumber(value) {
		let index = value.length - 1;
		while (index >= 0 && value.charAt(index) === " ") index -= 1;
		const end = index;
		while (index >= 0) {
			const char = value.charAt(index);
			if (char < "0" || char > "9") break;
			index -= 1;
		}
		if (end === index) return;
		const parsed = Number(value.slice(index + 1, end + 1));
		return Number.isFinite(parsed) ? parsed : void 0;
	}
	function leadingNumber(value) {
		let index = 0;
		while (index < value.length && value.charAt(index) === " ") index += 1;
		const start = index;
		while (index < value.length) {
			const char = value.charAt(index);
			if (char < "0" || char > "9") break;
			index += 1;
		}
		if (start === index) return;
		const parsed = Number(value.slice(start, index));
		return Number.isFinite(parsed) ? parsed : void 0;
	}
	function parseCountFromText(text) {
		const collapsed = text.replaceAll(/\s+/g, " ").toLowerCase();
		let searchFrom = 0;
		while (searchFrom < collapsed.length) {
			const markerIndex = collapsed.indexOf(COUNT_MARKER, searchFrom);
			if (markerIndex === -1) return;
			const window = collapsed.slice(Math.max(0, markerIndex - 24), markerIndex);
			const slashIndex = window.lastIndexOf("/");
			if (slashIndex !== -1) {
				const earned = trailingNumber(window.slice(0, slashIndex));
				const total = leadingNumber(window.slice(slashIndex + 1));
				if (earned !== void 0 && total !== void 0) return {
					earned,
					total
				};
			}
			searchFrom = markerIndex + 13;
		}
	}
	function parseCount(document_) {
		const fromBody = parseCountFromText(documentBody(document_)?.textContent ?? "");
		if (fromBody) return fromBody;
		for (const element of document_.querySelectorAll("h1, h2, h3, h4, h5, strong, span, div, p")) {
			const text = element.textContent;
			const lowered = text.replaceAll(/\s+/g, " ").toLowerCase();
			if (!lowered.includes("achievements") || !lowered.includes("/")) continue;
			const parsed = parseCountFromText(text);
			if (parsed) return parsed;
		}
	}
	function isAchievementsDocumentReady(document_ = document) {
		return parseCount(document_) !== void 0;
	}
	async function waitForAchievementsDocument(timeoutMs = 12e3) {
		if (isAchievementsDocumentReady(document)) return;
		await new Promise((resolve) => {
			let isSettled = false;
			const observer = new MutationObserver(() => {
				if (isAchievementsDocumentReady(document)) finish();
			});
			const timer = setTimeout(finish, timeoutMs);
			function finish() {
				if (isSettled) return;
				isSettled = true;
				observer.disconnect();
				clearTimeout(timer);
				resolve();
			}
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		});
	}
	function isEarnedCardText(text) {
		return !NOT_EARNED_PATTERN.test(text);
	}
	function achievementNames(definition) {
		return [definition.title, ...definition.aliases ?? []];
	}
	function segmentForAchievement(collapsed, achievement) {
		const haystack = collapsed.toLowerCase();
		let start = -1;
		let matchedLength = 0;
		for (const name of achievementNames(achievement)) {
			const index = haystack.indexOf(name.toLowerCase());
			if (index === -1) continue;
			if (!(start === -1 || index < start)) continue;
			start = index;
			matchedLength = name.length;
		}
		if (start === -1) return;
		let end = collapsed.length;
		for (const other of ACHIEVEMENTS) {
			if (other.id === achievement.id) continue;
			for (const name of achievementNames(other)) {
				const index = haystack.indexOf(name.toLowerCase(), start + matchedLength);
				if (index !== -1 && index < end) end = index;
			}
		}
		return collapsed.slice(start, end);
	}
	function recordProgress(items, definition, isEarned) {
		if (items[definition.id]?.isEarned === true) return;
		items[definition.id] = {
			id: definition.id,
			title: definition.title,
			isEarned
		};
	}
	function isCardUnearned(card) {
		return card.classList.contains("unachieved") || !card.classList.contains("achieved") && !isEarnedCardText(card.textContent);
	}
	function scrapeFromCards(document_, items) {
		const preferred = document_.querySelectorAll(".achievement-card");
		const nodes = preferred.length > 0 ? preferred : document_.querySelectorAll(CARD_SELECTOR);
		for (const card of nodes) {
			if (card.querySelectorAll(".achievement-card").length > 1) continue;
			const definition = matchAchievementInText(card.textContent);
			if (!definition) continue;
			recordProgress(items, definition, !isCardUnearned(card));
		}
		return nodes.length;
	}
	function scrapeFromAchievementSegments(document_, items) {
		const collapsed = (documentBody(document_)?.textContent ?? "").replaceAll(/\s+/g, " ");
		for (const achievement of ACHIEVEMENTS) {
			if (items[achievement.id] !== void 0) continue;
			const segment = segmentForAchievement(collapsed, achievement);
			if (segment === void 0) continue;
			recordProgress(items, achievement, isEarnedCardText(segment));
		}
	}
	function isEarnedFromCollapsedText(collapsed, achievement) {
		const segment = segmentForAchievement(collapsed, achievement);
		return segment === void 0 ? void 0 : isEarnedCardText(segment);
	}
	function scrapeFromBodyText(document_, items) {
		const collapsed = (documentBody(document_)?.textContent ?? "").replaceAll(/\s+/g, " ");
		for (const achievement of ACHIEVEMENTS) {
			if (items[achievement.id] !== void 0) continue;
			const isEarned = isEarnedFromCollapsedText(collapsed, achievement);
			if (isEarned === void 0) continue;
			recordProgress(items, achievement, isEarned);
		}
	}
	function scrapeOptions(options) {
		const result = {};
		if (options.username !== void 0) result.username = options.username;
		if (options.pathHint !== void 0) result.pathHint = options.pathHint;
		return result;
	}
	function inferImpliedGroupEarnings(items) {
		const next = { ...items };
		const groups = new Set(ACHIEVEMENTS.map((achievement) => achievement.group));
		for (const group of groups) {
			const chain = ACHIEVEMENTS.filter((achievement) => achievement.group === group);
			const maxEarnedRank = Math.max(0, ...chain.filter((achievement) => next[achievement.id]?.isEarned === true).map((achievement) => achievement.rank));
			if (maxEarnedRank <= 0) continue;
			for (const achievement of chain) {
				if (achievement.rank >= maxEarnedRank) continue;
				if (next[achievement.id]?.isEarned === true) continue;
				next[achievement.id] = {
					id: achievement.id,
					title: achievement.title,
					isEarned: true
				};
			}
		}
		if (ACHIEVEMENTS.some((achievement) => achievement.group === "border-use" && next[achievement.id]?.isEarned === true)) {
			const firstBorder = ACHIEVEMENTS.find((achievement) => achievement.group === "border-first");
			if (firstBorder && next[firstBorder.id]?.isEarned !== true) next[firstBorder.id] = {
				id: firstBorder.id,
				title: firstBorder.title,
				isEarned: true
			};
		}
		return next;
	}
	function scrapeAchievementsFromDocument(document_, options = {}) {
		const username = options.username ?? readUsernameFromDocument(document_, options.pathHint);
		const items = {};
		const cardCount = scrapeFromCards(document_, items);
		scrapeFromAchievementSegments(document_, items);
		if (cardCount === 0 || Object.keys(items).length < ACHIEVEMENTS.length / 4) scrapeFromBodyText(document_, items);
		const inferred = inferImpliedGroupEarnings(items);
		const parsedCount = parseCount(document_);
		const earnedKnown = Object.values(inferred).filter((item) => item.isEarned).length;
		return {
			scrapedAt: new Date().toISOString(),
			username,
			earnedCount: parsedCount?.earned ?? earnedKnown,
			totalCount: parsedCount?.total ?? Math.max(ACHIEVEMENTS.length, Object.keys(inferred).length),
			items: inferred
		};
	}
	function isSnapshotFresh$1(snapshot) {
		if (!snapshot) return false;
		if (Object.keys(snapshot.items).length < MIN_FRESH_ITEM_COUNT) return false;
		const now = Date.now();
		const scrapedAt = Date.parse(snapshot.scrapedAt);
		return !Number.isNaN(scrapedAt) && now - scrapedAt < 216e5;
	}
	async function loadAchievementSnapshot() {
		const raw = await _GM.getValue(SNAPSHOT_KEY$1);
		if (!raw) return;
		try {
			const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
			if (typeof parsed !== "object" || !parsed) return;
			const snapshot = parsed;
			return typeof snapshot.scrapedAt === "string" && typeof snapshot.items === "object" ? snapshot : void 0;
		} catch {
			return;
		}
	}
	function mergeAchievementSnapshots(existing, incoming) {
		if (!existing || Object.keys(existing.items).length === 0) return incoming;
		if (Object.keys(incoming.items).length === 0) {
			const thin = {
				...existing,
				scrapedAt: incoming.scrapedAt,
				username: incoming.username ?? existing.username
			};
			if (incoming.userId !== void 0) thin.userId = incoming.userId;
			if (incoming.relayPostCount !== void 0) thin.relayPostCount = incoming.relayPostCount;
			const thinCredited = Math.max(incoming.relayPostCreditedCount ?? 0, existing.relayPostCreditedCount ?? 0);
			if (thinCredited > 0) thin.relayPostCreditedCount = thinCredited;
			const thinReactCredited = Math.max(incoming.relayReactCreditedCount ?? 0, existing.relayReactCreditedCount ?? 0);
			if (thinReactCredited > 0) thin.relayReactCreditedCount = thinReactCredited;
			return thin;
		}
		const items = { ...existing.items };
		for (const [id, progress] of Object.entries(incoming.items)) {
			const previous = items[id];
			items[id] = {
				...progress,
				isEarned: progress.isEarned || previous?.isEarned === true
			};
		}
		const inferred = inferImpliedGroupEarnings(items);
		const earnedKnown = Object.values(inferred).filter((item) => item.isEarned).length;
		const merged = {
			scrapedAt: incoming.scrapedAt,
			username: incoming.username ?? existing.username,
			earnedCount: Math.max(incoming.earnedCount, earnedKnown),
			totalCount: Math.max(incoming.totalCount, existing.totalCount, Object.keys(inferred).length),
			items: inferred
		};
		const userId = incoming.userId ?? existing.userId;
		if (userId !== void 0) merged.userId = userId;
		const relayPostCount = incoming.relayPostCount ?? existing.relayPostCount;
		if (relayPostCount !== void 0) merged.relayPostCount = relayPostCount;
		const relayPostCreditedCount = Math.max(incoming.relayPostCreditedCount ?? 0, existing.relayPostCreditedCount ?? 0);
		if (relayPostCreditedCount > 0) merged.relayPostCreditedCount = relayPostCreditedCount;
		const relayReactCreditedCount = Math.max(incoming.relayReactCreditedCount ?? 0, existing.relayReactCreditedCount ?? 0);
		if (relayReactCreditedCount > 0) merged.relayReactCreditedCount = relayReactCreditedCount;
		return merged;
	}
	async function saveAchievementSnapshot(snapshot) {
		const merged = mergeAchievementSnapshots(await loadAchievementSnapshot(), snapshot);
		const liveUsername = readUsernameFromDocument(document);
		const toStore = liveUsername && liveUsername !== merged.username ? {
			...merged,
			username: liveUsername
		} : merged;
		await _GM.setValue(SNAPSHOT_KEY$1, JSON.stringify(toStore));
		return toStore;
	}
	async function fetchDocument$1(path) {
		try {
			const response = await fetch(path, { headers: { Accept: "text/html" } });
			if (!response.ok) {
				console.warn("[Achievements] Failed to fetch", path, response.status);
				return;
			}
			return new DOMParser().parseFromString(await response.text(), "text/html");
		} catch (error) {
			console.warn("[Achievements] Fetch error for", path, error);
			return;
		}
	}
	async function fetchJson(path) {
		try {
			const response = await fetch(path, { headers: { Accept: "application/json, text/javascript, */*" } });
			if (!response.ok) {
				console.warn("[Achievements] Failed to fetch JSON", path, response.status);
				return;
			}
			return await response.json();
		} catch (error) {
			console.warn("[Achievements] JSON fetch error for", path, error);
			return;
		}
	}
	async function openPageDocument$1(path) {
		return new Promise((resolve) => {
			const iframe = document.createElement("iframe");
			iframe.setAttribute("aria-hidden", "true");
			iframe.style.cssText = "position:fixed;width:1px;height:1px;left:-9999px;top:0;opacity:0;pointer-events:none;border:0";
			const cleanup = () => {
				iframe.remove();
			};
			const timer = setTimeout(() => {
				cleanup();
				resolve(void 0);
			}, IFRAME_TIMEOUT_MS);
			iframe.addEventListener("load", () => {
				clearTimeout(timer);
				delay$2(IFRAME_SETTLE_MS$1).then(() => {
					const document_ = iframe.contentDocument ?? void 0;
					cleanup();
					resolve(document_);
				});
			});
			iframe.addEventListener("error", () => {
				clearTimeout(timer);
				cleanup();
				resolve(void 0);
			});
			document.body.append(iframe);
			iframe.src = path;
		});
	}
	async function loadAchievementsDocument(path) {
		const fetched = await fetchDocument$1(path);
		if (fetched && parseCount(fetched)) {
			const preview = scrapeAchievementsFromDocument(fetched, { pathHint: path });
			if (Object.keys(preview.items).length >= MIN_FRESH_ITEM_COUNT) return fetched;
			console.warn("[Achievements] fetch had count but thin items; trying iframe", Object.keys(preview.items).length);
		} else if (fetched && matchAchievementInText(documentBody(fetched)?.textContent ?? "")) {
			const preview = scrapeAchievementsFromDocument(fetched, { pathHint: path });
			if (Object.keys(preview.items).length >= MIN_FRESH_ITEM_COUNT) return fetched;
		}
		return openPageDocument$1(path);
	}
	function hasPersonalizationCosmeticItems(state) {
		return state.availableBorderIds.length > 0 || state.availableAvatarIds.length > 0 || state.selection.border !== void 0 || state.selection.avatar !== void 0;
	}
	async function loadPersonalizationDocument() {
		const fetched = await fetchDocument$1(PERSONALIZATION_PATH);
		if (fetched) {
			const state = readPersonalizationFormState(fetched);
			if (state && hasPersonalizationCosmeticItems(state)) return fetched;
			if (state) console.warn("[Achievements] profileCosmetics: fetch had form but no items; trying iframe");
		}
		return openPageDocument$1(PERSONALIZATION_PATH);
	}
	function unearthedWithAutomation(snapshot, key) {
		return ACHIEVEMENTS.filter((achievement) => {
			return achievement.automation === key && snapshot.items[achievement.id]?.isEarned !== true;
		});
	}
	function isAutomationChainComplete(snapshot, key) {
		const chain = ACHIEVEMENTS.filter((achievement) => achievement.automation === key);
		if (chain.length === 0) return true;
		let highest;
		for (const achievement of chain) if (!highest || achievement.rank > highest.rank) highest = achievement;
		if (highest && snapshot.items[highest.id]?.isEarned === true) return true;
		return chain.every((achievement) => snapshot.items[achievement.id]?.isEarned === true);
	}
	async function raceWithTimeout(promise, timeoutMs) {
		if (timeoutMs <= 0) return;
		let timer;
		try {
			return await Promise.race([promise, new Promise((resolve) => {
				timer = setTimeout(() => {
					resolve(void 0);
				}, timeoutMs);
			})]);
		} finally {
			if (timer !== void 0) clearTimeout(timer);
		}
	}
	async function visitPath(path) {
		if (await fetchDocument$1(path)) return;
		await openPageDocument$1(path);
	}
	async function visitPathsWithBudget(paths, budgetMs = AUTOMATION_BATCH_BUDGET_MS, onVisited, shouldContinue) {
		const deadline = Date.now() + budgetMs;
		const visited = [];
		async function visitNext(index) {
			const path = paths[index];
			if (path === void 0) return;
			if (shouldContinue && !await shouldContinue()) return;
			const remaining = deadline - Date.now();
			if (remaining <= 0) {
				console.warn("[Achievements] automation budget exceeded; skipping remaining visits");
				return;
			}
			const timeoutMs = Math.min(AUTOMATION_VISIT_TIMEOUT_MS, remaining);
			await raceWithTimeout(visitPath(path), timeoutMs);
			visited.push(path);
			onVisited?.(path, visited.length);
			await visitNext(index + 1);
		}
		await visitNext(0);
		return visited;
	}
	async function isAutomationKeyStillEnabled(key) {
		return isAchievementAutomationEnabled(await getAchievementSettings(), key);
	}
	function parsePersonalizationItemIds(document_, type) {
		const ids = new Set();
		for (const element of document_.querySelectorAll(`.account-personalization__personalization-item[data-type="${CSS.escape(type)}"][data-id]`)) {
			const value = element.dataset.id;
			if (!value) continue;
			const parsed = Number(value);
			if (Number.isFinite(parsed)) ids.add(parsed);
		}
		return [...ids];
	}
	async function assertJsonSuccess(response, label) {
		if (!response.ok) throw new Error(`${label} failed: HTTP ${response.status}`);
		const text = (await response.text()).trim();
		if (!text) return;
		let data;
		try {
			data = JSON.parse(text);
		} catch {
			return;
		}
		if (!data || typeof data !== "object") return;
		const record = data;
		if (record.success !== false) return;
		const message = typeof record.message === "string" ? record.message : "success: false";
		throw new Error(`${label} rejected: ${message}`);
	}
	function parseOptionalId(raw) {
		if (!raw || raw === "null") return;
		const parsed = Number(raw);
		return Number.isFinite(parsed) ? parsed : void 0;
	}
	function parseAvatarSelection(document_) {
		const source = document_.documentElement.textContent;
		const match = /saved\s*=\s*\{\s*avatar:\s*(\d+|null)\s*,\s*background:\s*(\d+|null)\s*,\s*border:\s*(\d+|null)/i.exec(source);
		if (match) return {
			avatar: parseOptionalId(match[1]),
			background: parseOptionalId(match[2]),
			border: parseOptionalId(match[3])
		};
		return {
			avatar: void 0,
			background: void 0,
			border: parseOptionalId(/(?:let|var|const)\s*selectedBorderId\s*=\s*(\d+)\s*;/i.exec(source)?.[1])
		};
	}
	function parseUserId(document_) {
		const source = document_.documentElement.textContent;
		const fromSaveUrl = /\/ajax\/user\/avatar\/save\/(\d+)/i.exec(source);
		if (fromSaveUrl?.[1]) {
			const parsed = Number(fromSaveUrl[1]);
			if (Number.isFinite(parsed)) return parsed;
		}
		const fromVariable = /(?:let|var|const)\s*user_id\s*=\s*(\d+)\s*;/i.exec(source);
		if (!fromVariable?.[1]) return;
		const parsed = Number(fromVariable[1]);
		return Number.isFinite(parsed) ? parsed : void 0;
	}
	function stripHtmlTags(html) {
		const container = document.createElement("div");
		container.innerHTML = html;
		return container.textContent.replaceAll(/\s+/g, " ").trim();
	}
	function readPersonalizationFormState(document_) {
		const form = document_.querySelector("form[action$=\"/account/update-personalization\"]");
		const token = form?.querySelector("input[name=\"user_account_personalization[_token]\"]")?.value;
		const customTitle = form?.querySelector("input[name=\"user_account_personalization[customTitle]\"]")?.value ?? "";
		const aboutHtml = form?.querySelector("textarea[name=\"user_account_personalization[about]\"]")?.value ?? "";
		if (!token || !form.action) return;
		return {
			aboutAction: form.action,
			aboutToken: token,
			customTitle,
			aboutHtml,
			userId: parseUserId(document_),
			selection: parseAvatarSelection(document_),
			availableBorderIds: parsePersonalizationItemIds(document_, "border"),
			availableAvatarIds: parsePersonalizationItemIds(document_, "avatar")
		};
	}
	async function submitPersonalizationUpdate(state, values) {
		const body = new URLSearchParams({
			"user_account_personalization[customTitle]": values.customTitle,
			"user_account_personalization[about]": values.aboutHtml,
			"user_account_personalization[_token]": state.aboutToken
		});
		const response = await fetch(state.aboutAction, {
			method: "POST",
			headers: {
				Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
				"Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
			},
			body
		});
		if (!response.ok) throw new Error(`POST ${state.aboutAction} failed: ${response.status}`);
	}
	function encodeAvatarSlot(value) {
		return value === void 0 ? "null" : String(value);
	}
	async function saveAvatarSelection(userId, selection) {
		await assertJsonSuccess(await fetch(`/ajax/user/avatar/save/${userId}`, {
			method: "POST",
			headers: {
				Accept: "application/json, text/plain, */*",
				"Content-Type": "application/json"
			},
			body: `{"avatar":${encodeAvatarSlot(selection.avatar)},"background":${encodeAvatarSlot(selection.background)},"border":${encodeAvatarSlot(selection.border)}}`
		}), `POST /ajax/user/avatar/save/${userId}`);
	}
	async function didSubmitAboutMeAutomation(snapshot, state) {
		if (snapshot.items["add-about-me"]?.isEarned === true) return false;
		const cooldowns = await loadAutomationCooldowns();
		const thisMonth = utcMonthString();
		if (cooldowns.aboutMeSubmittedMonth === thisMonth) return false;
		const aboutHtml = stripHtmlTags(state.aboutHtml).length > 0 ? state.aboutHtml : "<p>Hi</p>";
		const customTitle = state.customTitle.trim().length > 0 ? state.customTitle : "About me";
		console.log("[Achievements] profileCosmetics: submitting about-me", {
			customTitle,
			aboutHtml
		});
		await submitPersonalizationUpdate(state, {
			customTitle,
			aboutHtml
		});
		await saveAutomationCooldowns({ aboutMeSubmittedMonth: thisMonth });
		return true;
	}
	function requiresExtraBorderVariety(snapshot) {
		const useGroup = ACHIEVEMENTS.filter((achievement) => achievement.group === "border-use");
		const maxEarnedUseRank = Math.max(0, ...useGroup.filter((achievement) => snapshot.items[achievement.id]?.isEarned === true).map((achievement) => achievement.rank));
		if (useGroup.some((achievement) => achievement.rank > maxEarnedUseRank && snapshot.items[achievement.id]?.isEarned === false)) return true;
		const firstBorder = ACHIEVEMENTS.find((achievement) => achievement.group === "border-first");
		return Boolean(maxEarnedUseRank === 0 && firstBorder && snapshot.items[firstBorder.id]?.isEarned === false);
	}
	function canAttemptBorderRotation(snapshot, cooldowns, today, isForce) {
		if (cooldowns.borderRotatedDate !== today) return true;
		return isForce && requiresExtraBorderVariety(snapshot);
	}
	function delayRelayStep(ms = RELAY_STEP_DELAY_MS) {
		return delay$2(ms);
	}
	async function clearRelayPendingDelete() {
		await saveAutomationCooldowns({ relayPendingDeleteId: "" });
	}
	async function abortRelayPosts(reason) {
		console.warn("[Achievements] relayPosts aborted", reason);
		await saveAutomationCooldowns({
			relayPostsAbortedAt: new Date().toISOString(),
			relayPostsAbortReason: reason
		});
		showAoToast(`Relay post automation stopped: ${reason}`);
	}
	async function clearRelayPostsAbort() {
		await saveAutomationCooldowns({
			relayPostsAbortedAt: "",
			relayPostsAbortReason: ""
		});
	}
	async function syncRelayProgressSnapshot(snapshot, username) {
		const refreshed = await refreshSnapshotAfterAutomation(snapshot, username);
		return enrichSnapshotWithRelayPosts({
			...refreshed,
			...snapshot.relayPostCreditedCount !== void 0 && { relayPostCreditedCount: Math.max(refreshed.relayPostCreditedCount ?? 0, snapshot.relayPostCreditedCount) }
		}, username);
	}
	async function publishRelayProgress(snapshot, progress, target) {
		const next = withRelayPostCreditedCount(snapshot, progress);
		await saveAchievementSnapshot(next);
		console.log("[Achievements] relayPosts progress", {
			progress,
			target,
			credited: next.relayPostCreditedCount
		});
		return next;
	}
	async function resolvePendingRelayDelete(pendingId) {
		const { isGone } = await deleteRelayPostAndVerify(pendingId, { delay: delayRelayStep });
		if (!isGone) {
			await abortRelayPosts(`could not delete relay ${pendingId} (post still exists)`);
			return "stuck";
		}
		await clearRelayPendingDelete();
		await clearRelayPostsAbort();
		return "gone";
	}
	async function waitForRelayCreateCooldown() {
		const cooldowns = await loadAutomationCooldowns();
		const lastMs = cooldowns.relayLastCreateAt ? Date.parse(cooldowns.relayLastCreateAt) : NaN;
		if (Number.isNaN(lastMs)) return;
		const waitMs = Math.max(0, lastMs + RELAY_CREATE_COOLDOWN_MS - Date.now());
		if (waitMs <= 0) return;
		console.log("[Achievements] relayPosts waiting for create cooldown", { waitMs });
		showAoToast(`Relay posts: waiting ${String(Math.ceil(waitMs / 1e3))}s before next create…`);
		await delay$2(waitMs);
	}
	async function createRelayPostWithCooldown(postNumber) {
		async function attemptCreate(attempt) {
			await waitForRelayCreateCooldown();
			const form = await fetchRelayCreateForm();
			if (!form) throw new Error("could not scrape Relay create form / CSRF token");
			try {
				const postId = await createRelayPost(form, relayPostContentForNumber(postNumber));
				await saveAutomationCooldowns({ relayLastCreateAt: new Date().toISOString() });
				return postId;
			} catch (error) {
				if (!(error instanceof RelayCreateRateLimitedError)) throw error;
				console.warn("[Achievements] relayPosts create rate-limited; will retry", {
					attempt,
					postNumber
				});
				await saveAutomationCooldowns({ relayLastCreateAt: new Date().toISOString() });
				showAoToast(`Relay posts: rate-limited on #${String(postNumber)}, retrying after cooldown…`);
				return await attemptCreate(attempt + 1);
			}
		}
		return attemptCreate(1);
	}
	function isRecoverableRelayAbort(reason) {
		if (!reason) return false;
		return /rate-limited|my-feed|missing post id/i.test(reason);
	}
	async function runOneRelayCreateDeleteCycle(postNumber) {
		let postId;
		try {
			postId = await createRelayPostWithCooldown(postNumber);
		} catch (error) {
			await abortRelayPosts(`create failed: ${error instanceof Error ? error.message : String(error)}`);
			return "error";
		}
		await saveAutomationCooldowns({ relayPendingDeleteId: postId });
		console.log("[Achievements] relayPosts pending delete", {
			postId,
			postNumber
		});
		await delayRelayStep();
		let verified;
		try {
			verified = await deleteRelayPostAndVerify(postId, {
				delay: delayRelayStep,
				shouldForceDelete: true
			});
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			await abortRelayPosts(`delete failed for ${postId}: ${message}`);
			return "error";
		}
		if (!verified.isGone) {
			await abortRelayPosts(`could not delete relay ${postId} (post still exists)`);
			return "stuck";
		}
		await clearRelayPendingDelete();
		showAoToast(`Deleted Relay post #${String(postNumber)}`);
		return "ok";
	}
	function relayProgressValue(snapshot) {
		return effectiveRelayPostCount(snapshot.relayPostCount, snapshot.items, snapshot.relayPostCreditedCount).count;
	}
	async function bumpRelayProgressAfterCycle(working, username, baseline, successfulCycles, target) {
		const synced = await syncRelayProgressSnapshot(working, username);
		return publishRelayProgress(synced, Math.max(baseline + successfulCycles, relayProgressValue(synced)), target);
	}
	async function didRunRelayCreateDeleteLoop(snapshot, pendingDeleteId) {
		let working = snapshot;
		const username = readUsernameFromDocument(document) ?? snapshot.username;
		const baseline = relayProgressValue(working);
		let successfulCycles = 0;
		const target = highestRelayPostThreshold();
		let didApply = false;
		showAoToast(`Relay posts: creating toward ${String(target)} (deletes after each)…`);
		if (pendingDeleteId) {
			if (await resolvePendingRelayDelete(pendingDeleteId) === "stuck") return false;
			didApply = true;
			successfulCycles += 1;
			working = await bumpRelayProgressAfterCycle(working, username, baseline, successfulCycles, target);
			await delayRelayStep();
		}
		async function didReachRelayTarget() {
			if (!await isAutomationKeyStillEnabled("relayPosts")) {
				console.log("[Achievements] relayPosts stopped (disabled in settings)");
				return true;
			}
			const progress = Math.max(relayProgressValue(working), baseline + successfulCycles);
			if (isRelayPostTargetReached(working.relayPostCount, working.items, working.relayPostCreditedCount) || progress >= target) return true;
			if (await runOneRelayCreateDeleteCycle(progress + 1) !== "ok") return false;
			didApply = true;
			successfulCycles += 1;
			working = await bumpRelayProgressAfterCycle(working, username, baseline, successfulCycles, target);
			await delayRelayStep();
			return await didReachRelayTarget();
		}
		if (await didReachRelayTarget() && didApply) showAoToast(`Relay posts caught up (~${String(target)} credited).`);
		return didApply;
	}
	async function didApplyRelayPostsAutomation(snapshot, settings) {
		if (!isAchievementAutomationEnabled(settings, "relayPosts")) return false;
		if (relayPostsLock.isRunning) {
			console.log("[Achievements] relayPosts already running; skip");
			return false;
		}
		let cooldowns = await loadAutomationCooldowns();
		if (cooldowns.relayPostsAbortedAt && isRecoverableRelayAbort(cooldowns.relayPostsAbortReason)) {
			console.log("[Achievements] relayPosts clearing recoverable abort", cooldowns.relayPostsAbortReason);
			await clearRelayPostsAbort();
			cooldowns = await loadAutomationCooldowns();
		}
		if (cooldowns.relayPostsAbortedAt) {
			if (cooldowns.relayPendingDeleteId) {
				relayPostsLock.isRunning = true;
				try {
					return await resolvePendingRelayDelete(cooldowns.relayPendingDeleteId) === "gone";
				} finally {
					relayPostsLock.isRunning = false;
				}
			}
			console.warn("[Achievements] relayPosts aborted; toggle off/on after fixing delete", cooldowns.relayPostsAbortReason);
			return false;
		}
		if (isRelayPostTargetReached(snapshot.relayPostCount, snapshot.items, snapshot.relayPostCreditedCount)) return false;
		relayPostsLock.isRunning = true;
		try {
			return await didRunRelayCreateDeleteLoop(snapshot, cooldowns.relayPendingDeleteId);
		} finally {
			relayPostsLock.isRunning = false;
		}
	}
	async function markRelayReactionsComplete() {
		hideAoWorkingToast(RELAY_REACT_WORKING_KIND);
		await saveAutomationCooldowns({
			relayReactionsCompletedAt: new Date().toISOString(),
			relayReactListingPage: 1
		});
	}
	function updateRelayReactWorkingToast(credited, target) {
		showAoWorkingToast(RELAY_REACT_WORKING_KIND, `Working · React to Relays — ${String(credited)}/${String(target)} thumbs-up`);
	}
	async function persistRelayReactProgress(state) {
		await saveAutomationCooldowns({
			relayReactedPostIds: state.reactedIds,
			relayReactListingPage: state.page,
			relayReactCreditedCount: state.credited,
			relayLastReactAt: new Date().toISOString()
		});
		state.working = {
			...state.working,
			relayReactCreditedCount: Math.max(state.working.relayReactCreditedCount ?? 0, state.credited)
		};
		await saveAchievementSnapshot(state.working);
	}
	async function reactToOneRelayPost(state, postId, target) {
		if (!await isAutomationKeyStillEnabled("relayReactions")) {
			console.log("[Achievements] relayReactions stopped (disabled in settings)");
			return {
				kind: "stop",
				didApply: state.didApply
			};
		}
		if (state.credited >= target) {
			await markRelayReactionsComplete();
			return { kind: "complete" };
		}
		const outcome = await createRelayReaction(postId);
		state.reactedIds = appendReactedPostIds(state.reactedIds, [postId]);
		if (outcome === "ok") {
			state.didApply = true;
			state.credited += 1;
			updateRelayReactWorkingToast(state.credited, target);
			await persistRelayReactProgress(state);
			await delayRelayReactStep();
			return { kind: "continue" };
		}
		await saveAutomationCooldowns({
			relayReactedPostIds: state.reactedIds,
			relayReactListingPage: state.page
		});
		if (outcome === "rateLimited") {
			console.warn("[Achievements] relayReactions rate-limited; backing off");
			await delayRelayReactStep(RELAY_REACT_RATE_LIMIT_BACKOFF_MS);
			return {
				kind: "stop",
				didApply: state.didApply
			};
		}
		if (outcome === "error") {
			await delayRelayReactStep();
			return {
				kind: "stop",
				didApply: state.didApply
			};
		}
		await delayRelayReactStep();
		return { kind: "continue" };
	}
	async function reactToFreshFeedIds(state, freshIds, target) {
		for (const postId of freshIds) {
			const step = await reactToOneRelayPost(state, postId, target);
			if (step.kind !== "continue") return step;
		}
		return { kind: "continue" };
	}
	async function didRescrapeCompleteRelayReactChain(state, username, pageWalk) {
		if (pageWalk % 2 !== 1) return false;
		state.working = await refreshSnapshotAfterAutomation(state.working, username);
		state.working = {
			...state.working,
			relayReactCreditedCount: Math.max(state.working.relayReactCreditedCount ?? 0, state.credited)
		};
		await saveAchievementSnapshot(state.working);
		return isAutomationChainComplete(state.working, "relayReactions");
	}
	async function loadFreshRelayReactIds(state) {
		const feedPath = relayReactFeedPath(state.page);
		const feedDocument = await fetchDocument$1(feedPath);
		if (!feedDocument) {
			console.warn("[Achievements] relayReactions feed fetch failed", feedPath);
			return {
				freshIds: [],
				shouldStop: true
			};
		}
		const pageIds = scrapeRelayFeedReactionPostIds(feedDocument);
		const attempted = new Set(state.reactedIds);
		const freshIds = pageIds.filter((id) => !attempted.has(String(id)));
		if (freshIds.length > 0) return {
			freshIds,
			shouldStop: false
		};
		state.page += 1;
		await saveAutomationCooldowns({ relayReactListingPage: state.page });
		if (pageIds.length === 0) {
			console.log("[Achievements] relayReactions feed exhausted", {
				page: state.page - 1,
				credited: state.credited
			});
			return {
				freshIds: [],
				shouldStop: true
			};
		}
		return {
			freshIds: [],
			shouldStop: false
		};
	}
	async function runOneRelayReactPage(state, target, username, pageWalk) {
		if (!await isAutomationKeyStillEnabled("relayReactions")) {
			console.log("[Achievements] relayReactions stopped (disabled in settings)");
			return {
				kind: "stop",
				didApply: state.didApply
			};
		}
		if (state.credited >= target || isAutomationChainComplete(state.working, "relayReactions")) {
			await markRelayReactionsComplete();
			return { kind: "complete" };
		}
		const { freshIds, shouldStop } = await loadFreshRelayReactIds(state);
		if (shouldStop) return {
			kind: "stop",
			didApply: state.didApply
		};
		if (freshIds.length === 0) return { kind: "continue" };
		const pageResult = await reactToFreshFeedIds(state, freshIds, target);
		if (pageResult.kind !== "continue") return pageResult;
		state.page += 1;
		await saveAutomationCooldowns({
			relayReactedPostIds: state.reactedIds,
			relayReactListingPage: state.page,
			relayReactCreditedCount: state.credited
		});
		if (await didRescrapeCompleteRelayReactChain(state, username, pageWalk)) {
			await markRelayReactionsComplete();
			return { kind: "complete" };
		}
		return { kind: "continue" };
	}
	function initialRelayReactSessionState(snapshot, cooldowns, credited) {
		return {
			didApply: false,
			credited,
			reactedIds: [...cooldowns.relayReactedPostIds ?? []],
			page: cooldowns.relayReactListingPage && cooldowns.relayReactListingPage > 0 ? Math.floor(cooldowns.relayReactListingPage) : 1,
			working: snapshot
		};
	}
	async function didApplyRelayReactionsAutomation(snapshot, settings) {
		if (!isAchievementAutomationEnabled(settings, "relayReactions")) return false;
		if (relayReactionsLock.isRunning) {
			console.log("[Achievements] relayReactions already running; skip");
			return false;
		}
		const cooldowns = await loadAutomationCooldowns();
		if (cooldowns.relayReactionsCompletedAt) return false;
		if (isAutomationChainComplete(snapshot, "relayReactions")) {
			await markRelayReactionsComplete();
			return false;
		}
		const target = highestRelayReactThreshold();
		const credited = Math.max(cooldowns.relayReactCreditedCount ?? 0, snapshot.relayReactCreditedCount ?? 0);
		if (credited >= target) {
			await markRelayReactionsComplete();
			return false;
		}
		const state = initialRelayReactSessionState(snapshot, cooldowns, credited);
		const username = readUsernameFromDocument(document) ?? snapshot.username;
		updateRelayReactWorkingToast(state.credited, target);
		relayReactionsLock.isRunning = true;
		try {
			for (let pageWalk = 0; pageWalk < 8; pageWalk += 1) {
				const step = await runOneRelayReactPage(state, target, username, pageWalk);
				if (step.kind === "complete") return true;
				if (step.kind === "stop") return step.didApply;
			}
			return state.didApply;
		} finally {
			hideAoWorkingToast(RELAY_REACT_WORKING_KIND);
			relayReactionsLock.isRunning = false;
		}
	}
	function galleryRotationCursor(availableIds, savedProductId, lastGalleryId) {
		if (lastGalleryId !== void 0 && availableIds.includes(lastGalleryId)) return lastGalleryId;
		if (savedProductId !== void 0 && availableIds.includes(savedProductId)) return savedProductId;
	}
	function galleryCandidatesAfter(availableIds, cursor, limit = 8) {
		if (availableIds.length === 0) return [];
		const sorted = availableIds.toSorted((a, b) => a - b);
		const startIndex = cursor === void 0 ? -1 : sorted.indexOf(cursor);
		const out = [];
		const max = Math.min(limit, sorted.length);
		for (let step = 1; step <= max; step += 1) {
			const id = sorted[(startIndex === -1 ? step - 1 : startIndex + step) % sorted.length];
			if (id === void 0 || out.includes(id)) continue;
			if (id === cursor && sorted.length > 1) continue;
			out.push(id);
		}
		return out;
	}
	async function readSavedSelectionAfterSave() {
		const document_ = await fetchDocument$1(`${PERSONALIZATION_PATH}?_=${String(Date.now())}`);
		if (!document_) return;
		return parseAvatarSelection(document_);
	}
	async function saveVerifiedSlot(options) {
		const { userId, base, slot, galleryId, beforeProductId, availableIds } = options;
		const next = {
			...base,
			[slot]: galleryId
		};
		if (slot === "border" && availableIds.length === 1 && availableIds[0] === galleryId) await saveAvatarSelection(userId, {
			...base,
			border: void 0
		});
		await saveAvatarSelection(userId, next);
		const afterProductId = (await readSavedSelectionAfterSave())?.[slot];
		return {
			didChange: afterProductId !== void 0 && afterProductId !== beforeProductId,
			afterProductId
		};
	}
	async function tryRotateGallerySlot(options) {
		const { userId, slot, availableIds, lastGalleryId, workingSelection } = options;
		const beforeProductId = workingSelection[slot];
		const cursor = galleryRotationCursor(availableIds, beforeProductId, lastGalleryId);
		const candidates = galleryCandidatesAfter(availableIds, cursor);
		console.log(`[Achievements] profileCosmetics: ${slot} candidates`, {
			savedProductId: beforeProductId,
			cursor,
			lastGalleryId,
			candidates
		});
		async function tryCandidate(index) {
			const galleryId = candidates[index];
			if (galleryId === void 0) return {
				didChange: false,
				detail: `${slot} unchanged (tried ${String(candidates.length)} gallery ids; saved product ${beforeProductId ?? "none"})`,
				selection: workingSelection
			};
			try {
				const result = await saveVerifiedSlot({
					userId,
					base: workingSelection,
					slot,
					galleryId,
					beforeProductId: workingSelection[slot],
					availableIds
				});
				if (!result.didChange) {
					console.warn(`[Achievements] profileCosmetics: ${slot} gallery id did not stick`, galleryId, "still", result.afterProductId ?? workingSelection[slot]);
					return await tryCandidate(index + 1);
				}
				return {
					didChange: true,
					detail: `${slot} ${beforeProductId ?? "none"} → ${result.afterProductId} (gallery ${galleryId})`,
					selection: {
						...workingSelection,
						[slot]: result.afterProductId
					},
					galleryId
				};
			} catch (error) {
				console.warn(`[Achievements] profileCosmetics: ${slot} save error`, galleryId, error);
				return await tryCandidate(index + 1);
			}
		}
		return tryCandidate(0);
	}
	async function saveCosmeticRotation(snapshot, state, cooldowns, today, isForce) {
		if (state.userId === void 0) return {
			didChange: false,
			detail: "no userId for avatar save"
		};
		const isWantsBorder = canAttemptBorderRotation(snapshot, cooldowns, today, isForce);
		const isWantsAvatar = cooldowns.avatarRotatedDate !== today;
		if (!isWantsBorder && !isWantsAvatar) return {
			didChange: false,
			detail: `already rotated today (border ${cooldowns.borderRotatedDate ?? "—"}, avatar ${cooldowns.avatarRotatedDate ?? "—"})`
		};
		if (state.availableBorderIds.length + state.availableAvatarIds.length === 0) return {
			didChange: false,
			detail: "no avatar/border gallery items found"
		};
		const parts = [];
		const cooldownPatch = {};
		let workingSelection = { ...state.selection };
		let didChange = false;
		if (isWantsBorder && state.availableBorderIds.length > 0) {
			const borderResult = await tryRotateGallerySlot({
				userId: state.userId,
				slot: "border",
				availableIds: state.availableBorderIds,
				workingSelection,
				lastGalleryId: cooldowns.borderGalleryId
			});
			parts.push(borderResult.detail);
			workingSelection = borderResult.selection;
			if (borderResult.didChange && borderResult.galleryId !== void 0) {
				cooldownPatch.borderRotatedDate = today;
				cooldownPatch.borderGalleryId = borderResult.galleryId;
				didChange = true;
			}
		}
		if (isWantsAvatar && state.availableAvatarIds.length > 0) {
			const avatarResult = await tryRotateGallerySlot({
				userId: state.userId,
				slot: "avatar",
				availableIds: state.availableAvatarIds,
				workingSelection,
				lastGalleryId: cooldowns.avatarGalleryId
			});
			parts.push(avatarResult.detail);
			if (avatarResult.didChange && avatarResult.galleryId !== void 0) {
				cooldownPatch.avatarRotatedDate = today;
				cooldownPatch.avatarGalleryId = avatarResult.galleryId;
				didChange = true;
			}
		}
		if (didChange) await saveAutomationCooldowns(cooldownPatch);
		return {
			didChange,
			detail: parts.join("; ") || "no cosmetic changes applied"
		};
	}
	async function didApplyVisitPagesAutomation(snapshot, settings) {
		if (!isAchievementAutomationEnabled(settings, "visitPages") || unearthedWithAutomation(snapshot, "visitPages").length === 0) return false;
		const cooldowns = await loadAutomationCooldowns();
		const today = utcDateString();
		if (cooldowns.visitPagesDate === today) return false;
		await visitPathsWithBudget([FAQ_PATH, HIVE_PATH]);
		await saveAutomationCooldowns({ visitPagesDate: today });
		return true;
	}
	async function didApplyProfileCosmeticsAutomation(snapshot, settings, isForce = false) {
		if (!isAchievementAutomationEnabled(settings, "profileCosmetics")) return false;
		if (profileCosmeticsLock.isRunning) {
			console.log("[Achievements] profileCosmetics: skipped overlapping run");
			return false;
		}
		profileCosmeticsLock.isRunning = true;
		try {
			const personalization = await loadPersonalizationDocument();
			if (!personalization) {
				console.warn("[Achievements] profileCosmetics: failed to fetch personalization page");
				return false;
			}
			const state = readPersonalizationFormState(personalization);
			if (!state) {
				console.warn("[Achievements] profileCosmetics: could not read form state — update-personalization form or token not found");
				return false;
			}
			console.log("[Achievements] profileCosmetics: state", {
				userId: state.userId,
				selection: state.selection,
				borderCount: state.availableBorderIds.length,
				avatarCount: state.availableAvatarIds.length,
				isForce
			});
			const cooldowns = await loadAutomationCooldowns();
			const today = utcDateString();
			const didAboutMe = await didSubmitAboutMeAutomation(snapshot, state);
			const cosmeticResult = await saveCosmeticRotation(snapshot, state, cooldowns, today, isForce);
			const notes = [didAboutMe ? "about-me submitted" : void 0, cosmeticResult.detail].filter((note) => Boolean(note));
			console.log("[Achievements] profileCosmetics: result", notes);
			const didChange = didAboutMe || cosmeticResult.didChange;
			const isWantsBorderAttempt = canAttemptBorderRotation(snapshot, cooldowns, today, isForce);
			const isWantsAvatarAttempt = cooldowns.avatarRotatedDate !== today;
			if (didChange) showAoToast(`Achievements cosmetics: ${[didAboutMe ? "about-me" : void 0, cosmeticResult.didChange ? cosmeticResult.detail : void 0].filter((part) => Boolean(part)).join(" · ")}`);
			else if (isWantsBorderAttempt || isWantsAvatarAttempt) showAoToast(`Achievements cosmetics skipped: ${notes.join(" · ")}`);
			return didChange;
		} finally {
			profileCosmeticsLock.isRunning = false;
		}
	}
	async function didApplyGameVaultAutomation(snapshot, settings) {
		if (!isAchievementAutomationEnabled(settings, "gameVault") || unearthedWithAutomation(snapshot, "gameVault").length === 0) return false;
		const cooldowns = await loadAutomationCooldowns();
		const today = utcDateString();
		if (cooldowns.gameVaultDate === today) return false;
		await visitPath(GAME_VAULT_PATH$1);
		await saveAutomationCooldowns({ gameVaultDate: today });
		return true;
	}
	function visitBatchLabel(kind) {
		return kind === "watch" ? "Watch videos" : "Read articles";
	}
	function visitBatchAutomationKey(kind) {
		return kind === "watch" ? "watchVideos" : "readArticles";
	}
	async function clearVisitBatchState(kind) {
		if (kind === "watch") {
			await saveAutomationCooldowns({
				watchVisitedPaths: [],
				watchListingPage: 1
			});
			return;
		}
		await saveAutomationCooldowns({
			readVisitedPaths: [],
			readListingPage: 1
		});
	}
	function visitCompletedAt(kind, cooldowns) {
		return kind === "watch" ? cooldowns.watchVideosCompletedAt : cooldowns.readArticlesCompletedAt;
	}
	async function markVisitAutomationComplete(kind) {
		hideAoWorkingToast(kind);
		const now = new Date().toISOString();
		if (kind === "watch") {
			await saveAutomationCooldowns({
				watchVideosCompletedAt: now,
				watchVisitedPaths: [],
				watchListingPage: 1
			});
			return;
		}
		await saveAutomationCooldowns({
			readArticlesCompletedAt: now,
			readVisitedPaths: [],
			readListingPage: 1
		});
	}
	function updateVisitWorkingToast(kind, openedTotal) {
		const noun = kind === "watch" ? "videos" : "articles";
		showAoWorkingToast(kind, `Working · ${visitBatchLabel(kind)} — ${String(openedTotal)} ${noun} opened`);
	}
	function isVisitAutomationIdle(snapshot, kind, cooldowns) {
		if (visitCompletedAt(kind, cooldowns)) return true;
		return isAutomationChainComplete(snapshot, visitBatchAutomationKey(kind));
	}
	async function settleIdleVisitAutomation(kind, cooldowns) {
		hideAoWorkingToast(kind);
		if (!visitCompletedAt(kind, cooldowns)) {
			await markVisitAutomationComplete(kind);
			return;
		}
		if (hasVisitBatchState(kind, cooldowns)) await clearVisitBatchState(kind);
	}
	function hasVisitBatchState(kind, cooldowns) {
		if (kind === "watch") return (cooldowns.watchVisitedPaths?.length ?? 0) > 0 || cooldowns.watchListingPage !== void 0 && cooldowns.watchListingPage > 1;
		return (cooldowns.readVisitedPaths?.length ?? 0) > 0 || cooldowns.readListingPage !== void 0 && cooldowns.readListingPage > 1;
	}
	function readVisitBatchCursor(kind, cooldowns) {
		const rawPage = kind === "watch" ? cooldowns.watchListingPage : cooldowns.readListingPage;
		const listingPage = rawPage !== void 0 && Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
		return {
			visitedPaths: kind === "watch" ? cooldowns.watchVisitedPaths : cooldowns.readVisitedPaths,
			listingPage
		};
	}
	async function saveVisitBatchProgress(kind, visitedPaths, listingPage) {
		if (kind === "watch") {
			await saveAutomationCooldowns({
				watchVisitedPaths: visitedPaths,
				watchListingPage: listingPage
			});
			return;
		}
		await saveAutomationCooldowns({
			readVisitedPaths: visitedPaths,
			readListingPage: listingPage
		});
	}
	async function collectVisitBatchPaths(kind, listingPage, visitedPaths) {
		const visited = new Set(visitedPaths);
		const paths = [];
		let page = listingPage > 0 ? listingPage : 1;
		async function didWalkEsiFrom(startPage) {
			page = startPage;
			let didHitEsi = false;
			for (let walk = 0; walk < 5; walk += 1) {
				if (paths.length >= 30) break;
				const payload = await fetchJson(esiListingPathForKind(kind, page));
				if (payload === void 0) break;
				didHitEsi = true;
				const extracted = itemPathsFromEsiPayload(payload, visited, 30 - paths.length);
				if (extracted.pageItemCount === 0) break;
				for (const path of extracted.paths) {
					paths.push(path);
					visited.add(path);
				}
				page += 1;
			}
			return didHitEsi;
		}
		let didSeeEsi = await didWalkEsiFrom(page);
		if (didSeeEsi && listingPage > 1 && paths.length === 0) {
			visited.clear();
			const prior = visitedPaths ?? [];
			for (const path of prior) visited.add(path);
			didSeeEsi = await didWalkEsiFrom(1) || didSeeEsi;
		}
		if (didSeeEsi || paths.length > 0) return {
			paths,
			listingPage: page
		};
		const listing = await fetchDocument$1(listingPathForKind(kind, listingPage));
		if (!listing) return {
			paths: [],
			listingPage
		};
		const htmlPaths = selectBatchPaths(listing, kind, visitedPaths, 30);
		if (htmlPaths.length > 0) return {
			paths: htmlPaths,
			listingPage
		};
		return {
			paths: [],
			listingPage: nextListingPageFromDocument(listing, kind, listingPage) ?? listingPage + 1
		};
	}
	async function runOneVisitBatch(snapshot, kind, cooldowns, onOpened) {
		const automationKey = visitBatchAutomationKey(kind);
		if (!await isAutomationKeyStillEnabled(automationKey)) return {
			outcome: "disabled",
			opened: 0
		};
		if (isVisitAutomationIdle(snapshot, kind, cooldowns)) {
			await settleIdleVisitAutomation(kind, cooldowns);
			return {
				outcome: "complete",
				opened: 0
			};
		}
		const cursor = readVisitBatchCursor(kind, cooldowns);
		const collected = await collectVisitBatchPaths(kind, cursor.listingPage, cursor.visitedPaths);
		if (collected.paths.length === 0) {
			await saveVisitBatchProgress(kind, cursor.visitedPaths ?? [], collected.listingPage);
			return {
				outcome: "stalled",
				opened: 0
			};
		}
		const opened = await visitPathsWithBudget(collected.paths, VISIT_BATCH_BUDGET_MS, (_path, openedInBatch) => {
			onOpened?.(openedInBatch);
		}, async () => isAutomationKeyStillEnabled(automationKey));
		await saveVisitBatchProgress(kind, appendVisitedPaths(cursor.visitedPaths, opened), collected.listingPage);
		if (opened.length === 0) return {
			outcome: "stalled",
			opened: 0
		};
		return {
			outcome: "progress",
			opened: opened.length
		};
	}
	async function syncVisitProgressAfterBatch(working, username, kind, automationKey) {
		const snapshot = await refreshSnapshotAfterAutomation(working, username);
		await saveAchievementSnapshot(snapshot);
		if (!isAutomationChainComplete(snapshot, automationKey)) return {
			snapshot,
			isComplete: false
		};
		await markVisitAutomationComplete(kind);
		return {
			snapshot,
			isComplete: true
		};
	}
	async function applyVisitBatchOutcome(state, kind, username, batchIndex, outcome, opened, openedBeforeBatch) {
		if (outcome === "complete" || outcome === "disabled") return {
			shouldStop: true,
			result: state.didAny || outcome === "complete"
		};
		if (outcome === "stalled") {
			if (state.didRecycleVisited) return {
				shouldStop: true,
				result: state.didAny
			};
			state.didRecycleVisited = true;
			console.warn("[Achievements] visit batch stalled; recycling visited paths", kind);
			await clearVisitBatchState(kind);
			return {
				shouldStop: false,
				result: state.didAny
			};
		}
		state.didAny = true;
		state.openedTotal = openedBeforeBatch + opened;
		updateVisitWorkingToast(kind, state.openedTotal);
		if (batchIndex % 2 !== 1) return {
			shouldStop: false,
			result: state.didAny
		};
		const rescrape = await syncVisitProgressAfterBatch(state.working, username, kind, visitBatchAutomationKey(kind));
		state.working = rescrape.snapshot;
		if (rescrape.isComplete) return {
			shouldStop: true,
			result: true
		};
		return {
			shouldStop: false,
			result: state.didAny
		};
	}
	async function didApplyVisitBatchUntilComplete(snapshot, settings, kind) {
		const automationKey = visitBatchAutomationKey(kind);
		let cooldowns = await loadAutomationCooldowns();
		if (isVisitAutomationIdle(snapshot, kind, cooldowns)) {
			await settleIdleVisitAutomation(kind, cooldowns);
			return false;
		}
		if (!isAchievementAutomationEnabled(settings, automationKey)) return false;
		const username = readUsernameFromDocument(document) ?? snapshot.username;
		const state = {
			working: snapshot,
			didAny: false,
			didRecycleVisited: false,
			openedTotal: 0
		};
		updateVisitWorkingToast(kind, 0);
		try {
			for (let batch = 0; batch < 50; batch += 1) {
				if (!await isAutomationKeyStillEnabled(automationKey)) {
					console.log("[Achievements] visit batch stopped (disabled in settings)", kind);
					return state.didAny;
				}
				cooldowns = await loadAutomationCooldowns();
				const openedBeforeBatch = state.openedTotal;
				const { outcome, opened } = await runOneVisitBatch(state.working, kind, cooldowns, (openedInBatch) => {
					state.openedTotal = openedBeforeBatch + openedInBatch;
					updateVisitWorkingToast(kind, state.openedTotal);
				});
				const step = await applyVisitBatchOutcome(state, kind, username, batch, outcome, opened, openedBeforeBatch);
				if (step.shouldStop) return step.result;
			}
			return state.didAny;
		} finally {
			hideAoWorkingToast(kind);
		}
	}
	async function didApplyReadArticlesAutomation(snapshot, settings) {
		return didApplyVisitBatchUntilComplete(snapshot, settings, "read");
	}
	async function didApplyWatchVideosAutomation(snapshot, settings) {
		return didApplyVisitBatchUntilComplete(snapshot, settings, "watch");
	}
	async function didApplyAchievementAutomations(snapshot, settings, isForce = false, phase = "all") {
		const isLight = phase === "light" || phase === "all";
		const isHeavy = phase === "heavy" || phase === "all";
		const tasks = [];
		if (isLight) tasks.push(didApplyVisitPagesAutomation(snapshot, settings), didApplyProfileCosmeticsAutomation(snapshot, settings, isForce), didApplyGameVaultAutomation(snapshot, settings));
		if (isHeavy) {
			const cooldowns = await loadAutomationCooldowns();
			if (isVisitAutomationIdle(snapshot, "read", cooldowns)) await settleIdleVisitAutomation("read", cooldowns);
			else tasks.push(didApplyReadArticlesAutomation(snapshot, settings));
			if (isVisitAutomationIdle(snapshot, "watch", cooldowns)) await settleIdleVisitAutomation("watch", cooldowns);
			else tasks.push(didApplyWatchVideosAutomation(snapshot, settings));
			tasks.push(didApplyRelayPostsAutomation(snapshot, settings), didApplyRelayReactionsAutomation(snapshot, settings));
		}
		if (tasks.length === 0) return false;
		return (await Promise.all(tasks)).some(Boolean);
	}
	async function runDeferredHeavyAchievementAutomations(options = {}) {
		if (deferredHeavyAutomationsLock.isRunning) return;
		const settings = await getAchievementSettings();
		if (!settings.runAutomatically) return;
		deferredHeavyAutomationsLock.isRunning = true;
		try {
			const snapshot = await loadAchievementSnapshot();
			if (!snapshot) return;
			if (!await didApplyAchievementAutomations(snapshot, settings, options.isForce === true, "heavy")) return;
			await saveAchievementSnapshot(await refreshSnapshotAfterAutomation(snapshot, readUsernameFromDocument(document) ?? snapshot.username));
		} finally {
			deferredHeavyAutomationsLock.isRunning = false;
		}
	}
	async function runAchievementAutomations(snapshot, settings, options = {}) {
		if (!settings.runAutomatically) return snapshot;
		return await didApplyAchievementAutomations(snapshot, settings, options.isForce === true, options.phase ?? "light") ? refreshSnapshotAfterAutomation(snapshot, readUsernameFromDocument(document) ?? snapshot.username) : snapshot;
	}
	function requiresAchievementHydrate(snapshot, isEnabled = true, isForce = false) {
		if (!isEnabled) return false;
		return isForce || !isSnapshotFresh$1(snapshot);
	}
	async function resolveRelayUserId(snapshot, username) {
		if (snapshot.userId !== void 0) return snapshot.userId;
		const personalization = await fetchDocument$1(PERSONALIZATION_PATH);
		if (personalization) {
			const fromPersonalization = parseUserId(personalization);
			if (fromPersonalization !== void 0) return fromPersonalization;
		}
		if (!username) return;
		const profile = await fetchDocument$1(memberProfilePath(username));
		return profile ? readRelayUserIdFromDocument(profile) : void 0;
	}
	async function enrichSnapshotWithRelayPosts(snapshot, username) {
		const userId = await resolveRelayUserId(snapshot, username ?? snapshot.username);
		if (userId === void 0) {
			console.warn("[Achievements] relay posts: no userId");
			return snapshot;
		}
		const document_ = await fetchDocument$1(relayPostsUserPath(userId));
		if (!document_) return snapshot.userId === userId ? snapshot : {
			...snapshot,
			userId
		};
		const postCount = countRelayPostsFromDocument(document_);
		console.log("[Achievements] relay posts counted", {
			userId,
			postCount
		});
		return withRelayPostCount(snapshot, postCount, userId);
	}
	async function scrapeAchievementsSnapshot(username) {
		if (isAchievementsPage()) {
			await waitForAchievementsDocument();
			return scrapeAchievementsFromDocument(document, scrapeOptions({ username }));
		}
		const path = resolveAchievementsUrl(username);
		if (!path) return emptySnapshot(username);
		const document_ = await loadAchievementsDocument(path);
		return document_ ? scrapeAchievementsFromDocument(document_, scrapeOptions({
			username,
			pathHint: path
		})) : void 0;
	}
	async function refreshSnapshotAfterAutomation(snapshot, username) {
		const resolvedUsername = readUsernameFromDocument(document) ?? snapshot.username ?? username;
		const path = resolveAchievementsUrl(resolvedUsername);
		if (path) {
			const refreshed = await loadAchievementsDocument(path);
			if (refreshed) return scrapeAchievementsFromDocument(refreshed, scrapeOptions({
				username: resolvedUsername,
				pathHint: path
			}));
		}
		if (isAchievementsPage()) {
			await waitForAchievementsDocument();
			return scrapeAchievementsFromDocument(document, scrapeOptions({ username: resolvedUsername }));
		}
		return snapshot;
	}
	function isForceWithinCooldown(existing) {
		const scrapedAt = Date.parse(existing.scrapedAt);
		return !Number.isNaN(scrapedAt) && Date.now() - scrapedAt < FORCE_REFRESH_COOLDOWN_MS$1;
	}
	async function reuseFreshAchievementSnapshot(existing, username, settings, isUserRefresh) {
		if (settings.runAutomatically) await didApplyAchievementAutomations(existing, settings, isUserRefresh, "light");
		if (existing.relayPostCount === void 0) return saveAchievementSnapshot(await enrichSnapshotWithRelayPosts(existing, username));
		return existing;
	}
	async function scrapeAndEnrichAchievements(username, settings, isUserRefresh, existing) {
		let snapshot = await scrapeAchievementsSnapshot(username);
		const itemCount = snapshot ? Object.keys(snapshot.items).length : 0;
		if (!snapshot || itemCount < MIN_FRESH_ITEM_COUNT) {
			console.warn("[Achievements] scrape unusable; keeping previous snapshot", {
				itemCount,
				hadExisting: Boolean(existing)
			});
			if (existing && settings.runAutomatically) await didApplyAchievementAutomations(existing, settings, isUserRefresh, "light");
			return existing ?? snapshot;
		}
		snapshot = await enrichSnapshotWithRelayPosts(snapshot, username);
		if (await didApplyAchievementAutomations(snapshot, settings, isUserRefresh, "light")) {
			snapshot = await refreshSnapshotAfterAutomation(snapshot, username);
			snapshot = await enrichSnapshotWithRelayPosts(snapshot, username);
		}
		return saveAchievementSnapshot(snapshot);
	}
	async function ensureAchievementSnapshot(options = {}) {
		const existing = await loadAchievementSnapshot();
		const username = readUsernameFromDocument(document) ?? options.username ?? existing?.username;
		const isForce = options.force === true;
		const isUserRefresh = options.isUserRefresh === true;
		const settings = await getAchievementSettings();
		if (!isForce && existing && isSnapshotFresh$1(existing)) return reuseFreshAchievementSnapshot(existing, username, settings, isUserRefresh);
		if (isForce && existing && isForceWithinCooldown(existing)) {
			if (settings.runAutomatically) await didApplyAchievementAutomations(existing, settings, isUserRefresh, "light");
			return existing;
		}
		return scrapeAndEnrichAchievements(username, settings, isUserRefresh, existing);
	}
	function findDecidingComparator(task, previous, comparators) {
		if (previous === void 0 || previous.kind === "caution" || previous.constraints.pinFirst === true) return;
		for (const comparator of comparators) if (comparator.compare(task, previous) !== 0) return comparator.id;
	}
	function traceReasons(task, index, ordered, comparators, constraintReasons) {
		if (task.kind === "caution") return ["kind:caution"];
		const reasons = [];
		if (task.constraints.pinFirst === true) reasons.push("pinFirst");
		reasons.push(`kind:${task.kind}`, `readyAt:${String(task.timing.readyAtMs)}`);
		if (task.constraints.chain !== void 0) reasons.push(`chain:${task.constraints.chain}`);
		if (task.value.arp !== void 0) reasons.push(`arp:${String(task.value.arp)}`);
		const constraintTrace = constraintReasons.get(task.id);
		if (constraintTrace !== void 0) reasons.push(...constraintTrace);
		if (index > 0) {
			const decidedBy = findDecidingComparator(task, ordered[index - 1], comparators);
			if (decidedBy !== void 0) reasons.push(`decidedBy:${decidedBy}`);
		}
		return reasons;
	}
	function buildTrace(ordered, comparators, constraintReasons) {
		return ordered.map((task, index) => ({
			taskId: task.id,
			rank: index,
			reasons: traceReasons(task, index, ordered, comparators, constraintReasons)
		}));
	}
	function ensurePredecessorSet(map, id) {
		let set = map.get(id);
		if (!set) {
			set = new Set();
			map.set(id, set);
		}
		return set;
	}
	function buildPrecedenceEdges(tasks) {
		const idSet = new Set(tasks.map((t) => t.id));
		const predecessors = new Map();
		for (const task of tasks) {
			const afterIds = task.constraints.after ?? [];
			for (const dependencyId of afterIds) {
				if (!idSet.has(dependencyId)) continue;
				ensurePredecessorSet(predecessors, task.id).add(dependencyId);
			}
			const beforeIds = task.constraints.before ?? [];
			for (const followerId of beforeIds) {
				if (!idSet.has(followerId)) continue;
				ensurePredecessorSet(predecessors, followerId).add(task.id);
			}
		}
		return predecessors;
	}
	function hasAnyConstraintEdge(tasks) {
		return tasks.some((task) => task.constraints.after !== void 0 && task.constraints.after.length > 0 || task.constraints.before !== void 0 && task.constraints.before.length > 0);
	}
	function buildSuccessorMap(tasks, edges) {
		const successors = new Map();
		for (const task of tasks) successors.set(task.id, []);
		for (const [dependentId, predecessorSet] of edges) for (const predecessorId of predecessorSet) successors.get(predecessorId)?.push(dependentId);
		return successors;
	}
	function findCycles(tasks, edges) {
		const successors = buildSuccessorMap(tasks, edges);
		let nextIndex = 0;
		const indices = new Map();
		const lowlinks = new Map();
		const onStack = new Set();
		const stack = [];
		const components = [];
		function visit(nodeId) {
			indices.set(nodeId, nextIndex);
			lowlinks.set(nodeId, nextIndex);
			nextIndex++;
			stack.push(nodeId);
			onStack.add(nodeId);
			const neighbors = successors.get(nodeId) ?? [];
			for (const neighbor of neighbors) if (!indices.has(neighbor)) {
				visit(neighbor);
				lowlinks.set(nodeId, Math.min(lowlinks.get(nodeId) ?? 0, lowlinks.get(neighbor) ?? 0));
			} else if (onStack.has(neighbor)) lowlinks.set(nodeId, Math.min(lowlinks.get(nodeId) ?? 0, indices.get(neighbor) ?? 0));
			if (lowlinks.get(nodeId) !== indices.get(nodeId)) return;
			const component = [];
			let popped;
			do {
				popped = stack.pop();
				if (popped === void 0) break;
				onStack.delete(popped);
				component.push(popped);
			} while (popped !== nodeId);
			if (component.length > 1) components.push(component);
		}
		for (const task of tasks) if (!indices.has(task.id)) visit(task.id);
		return components;
	}
	function computeEffectiveInDegrees(tasks, edges, cycleMembers) {
		const inDegree = new Map();
		for (const task of tasks) {
			const predecessorSet = edges.get(task.id);
			if (!predecessorSet) {
				inDegree.set(task.id, 0);
				continue;
			}
			let count = 0;
			for (const predecessorId of predecessorSet) if (!(cycleMembers.has(task.id) && cycleMembers.has(predecessorId))) count++;
			inDegree.set(task.id, count);
		}
		return inDegree;
	}
	function buildEffectiveSuccessors(tasks, edges, cycleMembers) {
		const effectiveSuccessors = new Map();
		for (const task of tasks) effectiveSuccessors.set(task.id, []);
		for (const [dependentId, predecessorSet] of edges) for (const predecessorId of predecessorSet) if (!(cycleMembers.has(dependentId) && cycleMembers.has(predecessorId))) effectiveSuccessors.get(predecessorId)?.push(dependentId);
		return effectiveSuccessors;
	}
	function insertSorted(ready, task, compare) {
		for (let index = 0; index < ready.length; index++) {
			const current = ready[index];
			if (current !== void 0 && compare(task, current) < 0) {
				ready.splice(index, 0, task);
				return;
			}
		}
		ready.push(task);
	}
	function topoSort(tasks, edges, compare, cycleMembers) {
		const taskMap = new Map(tasks.map((t) => [t.id, t]));
		const inDegree = computeEffectiveInDegrees(tasks, edges, cycleMembers);
		const effectiveSuccessors = buildEffectiveSuccessors(tasks, edges, cycleMembers);
		const result = [];
		const ready = tasks.filter((t) => (inDegree.get(t.id) ?? 0) === 0).toSorted(compare);
		while (ready.length > 0) {
			const task = ready.shift();
			if (task === void 0) break;
			result.push(task);
			const successorIds = effectiveSuccessors.get(task.id) ?? [];
			for (const successorId of successorIds) {
				const degree = (inDegree.get(successorId) ?? 1) - 1;
				inDegree.set(successorId, degree);
				if (degree !== 0) continue;
				const successorTask = taskMap.get(successorId);
				if (successorTask !== void 0) insertSorted(ready, successorTask, compare);
			}
		}
		return result;
	}
	function recordConstraintTraceReasons(edges, cycleMembers, constraintReasons) {
		for (const [taskId, predecessorSet] of edges) {
			if (predecessorSet.size === 0 || cycleMembers.has(taskId)) continue;
			const reasons = constraintReasons.get(taskId) ?? [];
			for (const predecessorId of predecessorSet) reasons.push(`after:${predecessorId}`);
			constraintReasons.set(taskId, reasons);
		}
	}
	function applyConstraintOrder(tasks, compare) {
		const constraintReasons = new Map();
		if (!hasAnyConstraintEdge(tasks)) return {
			ordered: tasks.toSorted(compare),
			constraintReasons
		};
		const edges = buildPrecedenceEdges(tasks);
		const cycles = findCycles(tasks, edges);
		const cycleMembers = new Set();
		for (const cycle of cycles) for (const id of cycle) {
			cycleMembers.add(id);
			const reasons = constraintReasons.get(id) ?? [];
			reasons.push("constraintCycle");
			constraintReasons.set(id, reasons);
		}
		recordConstraintTraceReasons(edges, cycleMembers, constraintReasons);
		return {
			ordered: topoSort(tasks, edges, compare, cycleMembers),
			constraintReasons
		};
	}
	function rank(tasks, policy) {
		const cautions = tasks.filter((task) => task.kind === "caution");
		const nonCautions = tasks.filter((task) => task.kind !== "caution");
		const pinned = nonCautions.filter((t) => t.constraints.pinFirst === true);
		const rest = nonCautions.filter((t) => t.constraints.pinFirst !== true);
		const compare = (a, b) => {
			for (const comparator of policy.comparators) {
				const delta = comparator.compare(a, b);
				if (delta !== 0) return delta;
			}
			return 0;
		};
		const sortedPinned = pinned.toSorted(compare);
		const { ordered: sortedRest, constraintReasons } = applyConstraintOrder(rest, compare);
		const ordered = [
			...cautions,
			...sortedPinned,
			...sortedRest
		];
		return {
			ordered,
			trace: buildTrace(ordered, policy.comparators, constraintReasons)
		};
	}
	function debugRankTrace(result) {
		const global = globalThis;
		if (global.__AWA_PLAN_TRACE__ !== true && global.__AWA_ACTION_TRACE__ !== true) return;
		for (const decision of result.trace) console.debug(`[plan] #${String(decision.rank)} ${decision.taskId}: ${decision.reasons.join(", ")}`);
	}
	function taskDeadlineMs(task) {
		return task.timing.deadlineMs ?? Number.POSITIVE_INFINITY;
	}
	function twitchDayArp(bonuses, siteState, isToday) {
		const cap = (siteState.watchTwitch?.capArp ?? BASE_ACTIVITY.watchTwitchBasePerDay) + bonuses.watchTwitch;
		const remaining = twitchWatchRemainingMs(siteState, bonuses.watchTwitch) / 6e4;
		return (isToday ? remaining : cap) * (1 + bonuses.allArpPct);
	}
	function twitchDayDurationMs(bonuses, siteState, isToday) {
		const cap = (siteState.watchTwitch?.capArp ?? BASE_ACTIVITY.watchTwitchBasePerDay) + bonuses.watchTwitch;
		const remaining = twitchWatchRemainingMs(siteState, bonuses.watchTwitch) / 6e4;
		return (isToday ? remaining : cap) * TWITCH_MS_PER_ARP;
	}
	function timeOnSiteDayArp(bonuses) {
		return (BASE_ACTIVITY.timeOnSiteBasePerDay + bonuses.timeOnSite) * (1 + bonuses.allArpPct);
	}
	function dailyCalendarDayArp(bonuses) {
		return (BASE_ACTIVITY.dailyCalendarBasePerDay + bonuses.dailyCalendar) * (1 + bonuses.allArpPct);
	}
	function dailyQuestDayArp(bonuses, onDay) {
		const weekend = onDay.getUTCDay() === 0 || onDay.getUTCDay() === 6 ? BASE_ACTIVITY.weekendQuestBase : 0;
		return (BASE_ACTIVITY.dailyQuestBase + weekend) * (1 + bonuses.allArpPct);
	}
	function hasAllArpEffect(artifacts) {
		return collectBonuses(artifacts).allArpPct > 0;
	}
	function canAssembleAllArp(owned) {
		const ids = new Set(owned.map((artifact) => artifact.familyId));
		if (ids.has("herkow-plasma-chamber")) return true;
		return ARTIFACT_SETS.find((set) => set.id === "zorathian-renaissance")?.memberIds.every((id) => ids.has(id)) === true;
	}
	function hasInventoryAllArp(owned) {
		return canAssembleAllArp(owned) || hasAllArpEffect(owned);
	}
	function unconstrainedAllArpCombo(owned) {
		if (owned.length === 0) return;
		const size = Math.min(3, owned.length);
		let best;
		let bestPct = 0;
		for (const combo of combinations(owned, size)) {
			const pct = collectBonuses(combo).allArpPct;
			if (pct <= bestPct) continue;
			bestPct = pct;
			best = combo;
		}
		return bestPct > 0 ? best : void 0;
	}
	function allArpEquipWaitMs(owned, settings, slotLocks, now = Date.now()) {
		if (hasAllArpEffect(currentLoadout(owned))) return 0;
		const combo = unconstrainedAllArpCombo(owned);
		return combo ? comboEquipWaitMs(combo, owned, settings, slotLocks, now) : void 0;
	}
	function shouldWaitForAllArpBeforeBattlePass(owned, settings, siteState, slotLocks, now = Date.now()) {
		if (!hasInventoryAllArp(owned) || hasAllArpEffect(currentLoadout(owned)) || battlePassClaimableArp(siteState.battlePass) <= 0) return false;
		const waitMs = allArpEquipWaitMs(owned, settings, slotLocks, now);
		if (waitMs === void 0) return false;
		const bpLeft = battlePassRemainingMs(siteState.battlePass, now);
		return bpLeft === void 0 || waitMs + BP_CLAIM_BUFFER_MS < bpLeft;
	}
	function shouldDeferBattlePassForContext(context) {
		const cached = deferBattlePassCache.get(context);
		if (cached !== void 0) return cached;
		const shouldDefer = shouldWaitForAllArpBeforeBattlePass(resolveOwnedList(context), context.settings, context.siteState, context.snapshot.slotLocks, resolveNow(context));
		deferBattlePassCache.set(context, shouldDefer);
		return shouldDefer;
	}
	function steamBasesInWearWindow(input) {
		const { state, waitMs, nowMs, horizonMs = COOLDOWN_MS } = input;
		const mondayResetMs = msUntilNextSteamQuestWeek(nowMs);
		const bases = [];
		const remaining = scrapedRemainingSteamQuestRewards(state);
		if (remaining && remaining.length > 0 && isActivityPending(state.caps, "steamQuests")) bases.push(...remaining);
		if (isResetInWearWindow(mondayResetMs, waitMs, horizonMs)) bases.push(...BASE_ACTIVITY.steamQuestBases);
		return bases;
	}
	function communityEventArp(input) {
		const { state, waitMs, horizonMs = COOLDOWN_MS, nowMs } = input;
		const event = state.communityEvent;
		if (!event?.isLive || !canEarnCommunityEventArp(event)) return 0;
		return communityEventClaimableArpInWearWindow(event, waitMs, horizonMs, nowMs);
	}
	function battlePassBoostAllArpExtra(readyBoosts, allArpPct) {
		if (readyBoosts <= 0 || allArpPct <= 0) return 0;
		return readyBoosts * 40 * allArpPct;
	}
	function isAllArpLockWorthBattlePassBoost(allArpPct, readyBoosts, lockNetVsFlat, options = {}) {
		if (options.hasPiggybackAllArp === true) return false;
		if (allArpPct <= 0 || readyBoosts <= 0) return false;
		return battlePassBoostAllArpExtra(readyBoosts, allArpPct) + lockNetVsFlat > 0;
	}
	function communityEventArpInSwapWindow(siteState, waitMs = 0, nowMs = Date.now()) {
		const event = siteState.communityEvent;
		if (!event?.isLive || !canEarnCommunityEventArp(event)) return 0;
		return communityEventClaimableArpInWearWindow(event, waitMs, COOLDOWN_MS, nowMs);
	}
	function scoreActivityOpportunities(breakdown, opps) {
		const byKey = new Map();
		for (const opp of opps) {
			const existing = byKey.get(opp.breakdownKey);
			if (existing) {
				existing.base += opp.baseArp;
				existing.categoryBonus += opp.categoryBonus ?? 0;
			} else byKey.set(opp.breakdownKey, {
				base: opp.baseArp,
				categoryBonus: opp.categoryBonus ?? 0
			});
		}
		let flatSum = 0;
		for (const [key, parts] of byKey) flatSum += setBreakdownParts(breakdown, key, parts.base, parts.categoryBonus);
		return flatSum;
	}
	function scoreWindowActivities(bonuses, context, waitMs) {
		const { settings, siteState } = context;
		const now = resolveNow(context);
		const acts = settings.activities;
		const breakdown = {};
		let flatSum = 0;
		const isEnabled = (key) => acts[key].enabled && acts[key].frequency > 0;
		const freq = (key) => isEnabled(key) ? acts[key].frequency : 0;
		for (const key of [
			"timeOnSite",
			"watchTwitch",
			"steamQuests",
			"dailyCalendar",
			"discordPoll",
			"dailyQuests",
			"steamCommunityEvent"
		]) {
			if (!isEnabled(key)) continue;
			const opps = ACTIVITIES[key].opportunities({
				state: siteState,
				bonuses,
				nowMs: now,
				waitMs,
				steamRewardMode: "scrapedOnly",
				frequency: freq(key)
			});
			if (opps.length > 0) flatSum += scoreActivityOpportunities(breakdown, opps);
		}
		const readyClaims = battlePassClaimableArp(siteState.battlePass);
		if (readyClaims > 0 && !shouldDeferBattlePassForContext(context)) {
			if (!hasAllArpEffect(currentLoadout(resolveOwnedList(context))) || bonuses.allArpPct > 0) flatSum += setBreakdownParts(breakdown, "battlePassClaims", readyClaims * 40);
		}
		return {
			flatSum,
			breakdown
		};
	}
	function comboMarketDiscountPct(combo) {
		return combo?.marketDiscountPct ?? 0;
	}
	function pickHighestWeeklyArpCombo(...combos) {
		let best;
		for (const combo of combos) {
			if (!combo) continue;
			if (!best || combo.weeklyArp > best.weeklyArp) best = combo;
		}
		return best;
	}
	function lockWindowArpLossLines(arpBest, discount) {
		const keys = new Set([...Object.keys(arpBest.breakdown), ...Object.keys(discount.breakdown)]);
		const lines = [];
		for (const key of keys) {
			const from = arpBest.breakdown[key]?.total ?? 0;
			const to = discount.breakdown[key]?.total ?? 0;
			const delta = from - to;
			if (delta === 0) continue;
			lines.push({
				key,
				from,
				to,
				delta
			});
		}
		return lines.toSorted((left, right) => Math.abs(right.delta) - Math.abs(left.delta));
	}
	function projectedRedeemableArp(context, ...windows) {
		const current = context.siteState.arpLog?.redeemableArp;
		if (current === void 0) return;
		return current + Math.max(0, ...windows.map((combo) => combo?.weeklyArp ?? 0));
	}
	function vaultListPrice(context, discountPct = 0) {
		return context.settings.pendingVaultPurchaseArp > 0 ? context.settings.pendingVaultPurchaseArp : gameVaultCatalogPrice(context.siteState, discountPct, resolveNow(context));
	}
	function vaultPurchasePriceNow(context, discountPct = 0) {
		const now = resolveNow(context);
		if (!isGameVaultCurrentlyOpen(context.siteState, discountPct, now)) return 0;
		const price = vaultListPrice(context, discountPct);
		return price <= 0 || !canAffordVaultPrice(context.siteState.arpLog?.redeemableArp, vaultPayArp(price, discountPct)) ? 0 : price;
	}
	function scoreCombo(three, context, waitMsOverride) {
		const bonuses = collectBonuses(three);
		const owned = resolveOwnedList(context);
		const now = resolveNow(context);
		const { flatSum, breakdown: rawBreakdown } = scoreWindowActivities(bonuses, context, waitMsOverride ?? comboEquipWaitMs(three, owned, context.settings, context.snapshot.slotLocks, now));
		const multiplier = 1 + bonuses.allArpPct;
		const windowArp = flatSum * multiplier;
		const breakdown = {};
		for (const [key, raw] of Object.entries(rawBreakdown)) {
			const preMultiplier = raw.base + raw.categoryBonus;
			const total = Math.round(preMultiplier * multiplier);
			const base = Math.round(raw.base);
			const categoryBonus = Math.round(raw.categoryBonus);
			breakdown[key] = {
				total,
				base,
				categoryBonus,
				allArpBonus: total - base - categoryBonus
			};
		}
		const marketplaceSavingsArp = vaultPurchasePriceNow(context, bonuses.marketDiscountPct) * bonuses.marketDiscountPct;
		return {
			artifacts: three,
			weeklyArp: Math.round(windowArp),
			marketplaceSavingsArp: Math.round(marketplaceSavingsArp),
			totalScore: Math.round(windowArp + marketplaceSavingsArp),
			allArpPct: bonuses.allArpPct,
			steamQuestsFlat: bonuses.steamQuests,
			watchTwitchFlat: bonuses.watchTwitch,
			dailyCalendarFlat: bonuses.dailyCalendar,
			discordPollFlat: bonuses.discordPoll,
			marketDiscountPct: bonuses.marketDiscountPct,
			activeSetNames: activeSets(three.map((a) => a.familyId)).map((s) => s.name),
			breakdown
		};
	}
	function monthlyUpgradeGain(artifact, toTier) {
		const family = getArtifactById(artifact.familyId);
		if (!family || family.effectUnit === "cosmetic") return 0;
		const delta = getNumericEffect(family, toTier) - getNumericEffect(family, artifact.tier);
		if (delta <= 0) return 0;
		if (family.effectType === ArtifactEffectType.AllArpPct) return Math.round(delta * MONTHLY_ARP_FOR_PCT);
		const uses = MONTHLY_CATEGORY_USES[family.effectType];
		return uses === void 0 ? 0 : Math.round(delta * uses);
	}
	function withUpgradedArtifact(artifact, toTier) {
		const family = getArtifactById(artifact.familyId);
		const upgraded = {
			...artifact,
			tier: toTier,
			displayName: family ? displayNameFor(family, toTier) : artifact.displayName
		};
		const nextCost = fragmentCostToUpgradeFrom(toTier);
		if (nextCost === void 0) delete upgraded.upgradeCost;
		else upgraded.upgradeCost = nextCost;
		return upgraded;
	}
	function replaceOwned(owned, instanceId, replacement) {
		return owned.map((artifact) => artifact.instanceId === instanceId ? replacement : artifact);
	}
	function upgradeFocusRank(familyId, order) {
		const index = order.indexOf(familyId);
		return index === -1 ? order.length : index;
	}
	function nextUpgradeCandidate(owned, focusOrder) {
		const candidates = [];
		for (const artifact of owned) {
			if (artifact.tier >= ArtifactTier.Interstellar) continue;
			const family = getArtifactById(artifact.familyId);
			const toTier = artifactTierAt(artifact.tier + 1);
			if (toTier === void 0 || family?.effects[toTier] === void 0) continue;
			const fragmentCost = artifact.upgradeCost ?? fragmentCostToUpgradeFrom(artifact.tier);
			if (fragmentCost === void 0) continue;
			const arpGain = monthlyUpgradeGain(artifact, toTier);
			if (arpGain <= 0) continue;
			candidates.push({
				artifact,
				fromTier: artifact.tier,
				toTier,
				fragmentCost,
				arpGain,
				efficiency: arpGain / fragmentCost,
				isAffordable: false
			});
		}
		return candidates.toSorted((left, right) => {
			const rankDelta = upgradeFocusRank(left.artifact.familyId, focusOrder) - upgradeFocusRank(right.artifact.familyId, focusOrder);
			if (rankDelta !== 0) return rankDelta;
			return right.arpGain === left.arpGain ? left.fragmentCost - right.fragmentCost : right.arpGain - left.arpGain;
		})[0];
	}
	function suggestUpgrades(owned, fragments) {
		const focusOrder = upgradeFocusOrder(new Set(owned.map((artifact) => artifact.familyId)));
		let remaining = fragments;
		let isSaving = false;
		let working = owned.map((artifact) => ({ ...artifact }));
		const path = [];
		while (path.length < UPGRADE_PATH_MAX) {
			const next = nextUpgradeCandidate(working, focusOrder);
			if (!next) break;
			const isAffordable = !isSaving && next.fragmentCost <= remaining;
			if (isAffordable) remaining -= next.fragmentCost;
			else isSaving = true;
			const ownedName = owned.find((artifact) => artifact.instanceId === next.artifact.instanceId)?.displayName ?? next.artifact.displayName;
			path.push({
				...next,
				artifact: {
					...next.artifact,
					displayName: ownedName
				},
				isAffordable
			});
			working = replaceOwned(working, next.artifact.instanceId, withUpgradedArtifact(next.artifact, next.toTier));
		}
		return path;
	}
	function siteStateAtNextUtcDay(state, midnightMs) {
		const watchTwitch = state.watchTwitch;
		return {
			...state,
			caps: {
				...state.caps,
				timeOnSite: "available",
				watchTwitch: "available",
				dailyCalendar: "available",
				dailyQuests: "available"
			},
			...watchTwitch && { watchTwitch: {
				...watchTwitch,
				scrapedAt: new Date(midnightMs + 1e3).toISOString(),
				baseArp: 0,
				bonusArp: 0,
				timeWatched: 0,
				isUnderCap: true,
				remainingMs: watchTwitch.capArp * 6e4
			} }
		};
	}
	function contextAtNextUtcDay(context) {
		const now = resolveNow(context);
		const midnightMs = now + msUntilNextUtcMidnight(now);
		return {
			...context,
			nowMs: midnightMs + 1e3,
			siteState: siteStateAtNextUtcDay(context.siteState, midnightMs)
		};
	}
	function shouldPreloadNextUtcDayLoadout(context) {
		const now = resolveNow(context);
		const untilMidnight = msUntilNextUtcMidnight(now);
		if (untilMidnight <= 0) return false;
		const cutoffMs = untilMidnight - utcDailyEndBufferMs(context.settings);
		if (cutoffMs <= 0) return true;
		const caps = context.siteState.caps;
		if (isActivityAvailable(caps, "timeOnSite") && TIME_ON_SITE_DURATION_MS$2 <= cutoffMs) return false;
		const twitchLeft = twitchWatchRemainingMs(context.siteState, 0, new Date(now));
		if (twitchLeft > 0 && twitchLeft <= cutoffMs) return false;
		if (isActivityPending(caps, "dailyCalendar") || isActivityPending(caps, "dailyQuests")) return false;
		return true;
	}
	function resolvePreloadNextUtcDayBest(owned, context, currentBest) {
		if (!shouldPreloadNextUtcDayLoadout(context)) return;
		const nextBest = findBestCombo(owned, contextAtNextUtcDay(context));
		if (!nextBest) return;
		if (currentBest && isSameLoadout$1(nextBest.artifacts, currentBest.artifacts)) return;
		const now = resolveNow(context);
		if (!isSameLoadout$1(nextBest.artifacts, currentLoadout(owned))) {
			if (comboEquipWaitMs(nextBest.artifacts, owned, context.settings, context.snapshot.slotLocks, now) >= msUntilNextUtcMidnight(now)) return;
		}
		return scoreCombo(nextBest.artifacts, context);
	}
	function scoreBoostThenFlatsSchedule(allArp, flat) {
		let total = flat.weeklyArp;
		for (const key of BOOST_THEN_FLATS_LUMP_KEYS) total += (allArp.breakdown[key]?.total ?? 0) - (flat.breakdown[key]?.total ?? 0);
		return total;
	}
	function waitingPersonalCeClaimAtMs(context) {
		const event = context.siteState.communityEvent;
		if (!event?.isLive || !canEarnCommunityEventArp(event)) return;
		if (breakDownCommunityEventPending(event).waitingPersonalArp <= 0) return;
		const needMs = communityEventPersonalNeedMs(event);
		return needMs >= 0 ? needMs : void 0;
	}
	function hasKnownBoostThenFlatsLumps(context) {
		if (waitingPersonalCeClaimAtMs(context) !== void 0) return true;
		return battlePassClaimableArp(context.siteState.battlePass) > 0;
	}
	function resolveBoostPhaseAllArp(owned, context) {
		const equipped = currentLoadout(owned);
		if (hasAllArpEffect(equipped)) {
			const scored = scoreCombo(equipped, context);
			return scored.allArpPct > 0 ? scored : void 0;
		}
		return findBestAllArpCombo(owned, context);
	}
	function boostPhaseEndMs(allArp, owned, context) {
		if (!hasKnownBoostThenFlatsLumps(context)) return;
		const now = resolveNow(context);
		const allArpWait = comboEquipWaitMs(allArp.artifacts, owned, context.settings, context.snapshot.slotLocks, now);
		const ceClaimAt = waitingPersonalCeClaimAtMs(context);
		if (ceClaimAt !== void 0 && allArpWait > ceClaimAt) {
			if (battlePassClaimableArp(context.siteState.battlePass) <= 0) return;
			return allArpWait;
		}
		return Math.max(allArpWait, ceClaimAt ?? 0);
	}
	function canWearFlatForTomorrowTwitchAfter(flat, owned, context, afterMs) {
		const now = resolveNow(context);
		const flatWait = comboEquipWaitMs(flat.artifacts, owned, context.settings, context.snapshot.slotLocks, now);
		const equipAt = Math.max(afterMs, flatWait);
		const midnight = msUntilNextUtcMidnight(now);
		const twitchFlat = collectBonuses(flat.artifacts).watchTwitch;
		const sitMs = ((context.siteState.watchTwitch?.capArp ?? BASE_ACTIVITY.watchTwitchBasePerDay) + twitchFlat) * TWITCH_MS_PER_ARP;
		return canCompleteInWearWindow(midnight, midnight + MS_PER_DAY, equipAt, sitMs, COOLDOWN_MS);
	}
	function preferBoostThenFlatsSchedule(best, owned, context) {
		if (best.allArpPct > 0) return;
		const allArp = resolveBoostPhaseAllArp(owned, context);
		if (!allArp || allArp.allArpPct <= 0) return;
		if (best.weeklyArp <= allArp.weeklyArp) return;
		const phase1End = boostPhaseEndMs(allArp, owned, context);
		if (phase1End === void 0) return;
		if (!canWearFlatForTomorrowTwitchAfter(best, owned, context, phase1End)) return;
		return scoreBoostThenFlatsSchedule(allArp, best) > best.weeklyArp ? allArp : void 0;
	}
	function findDeferredFrozenBest(owned, context) {
		if (!resolveDeferredAllArp(owned, context)) return;
		const equipped = currentLoadout(owned);
		return findBestComboBy(owned, context, (combo) => combo.weeklyArp, (combo) => combo.allArpPct > 0 || isSameLoadout$1(combo.artifacts, equipped));
	}
	function rejectUnequippedAllArpLockLoser(best, owned, context) {
		const equipped = currentLoadout(owned);
		if (best.allArpPct <= 0 || isSameLoadout$1(best.artifacts, equipped)) return;
		const waitMs = comboEquipWaitMs(best.artifacts, owned, context.settings, context.snapshot.slotLocks, resolveNow(context));
		if (waitMs <= 0 || isAllArpWorthTheLock(best.artifacts, owned, context, waitMs)) return;
		const flatBest = findBestComboBy(owned, context, (combo) => combo.weeklyArp, (combo) => combo.allArpPct <= 0 || isSameLoadout$1(combo.artifacts, equipped));
		if (!flatBest) return flatBest;
		return preferBoostThenFlatsSchedule(flatBest, owned, context) ?? flatBest;
	}
	function withBoostThenFlatsPreference(best, owned, context) {
		if (!best) return;
		return preferBoostThenFlatsSchedule(best, owned, context) ?? best;
	}
	function findBestCombo(owned, context) {
		const frozen = findDeferredFrozenBest(owned, context);
		if (frozen) return frozen;
		const best = findBestComboBy(owned, context, (combo) => combo.weeklyArp, () => true);
		if (!best) return;
		const lockFallback = rejectUnequippedAllArpLockLoser(best, owned, context);
		if (lockFallback) return lockFallback;
		return withBoostThenFlatsPreference(best, owned, context);
	}
	function allArpLockNetVsFlat(allArpArtifacts, owned, context, waitMs) {
		const allArpBonuses = collectBonuses(allArpArtifacts);
		const alternative = bestFlatBonusesForLock(owned, context, waitMs);
		if (!alternative) return 0;
		return communityEventArpInSwapWindow(context.siteState, waitMs) * allArpBonuses.allArpPct + forcedDailyArpDelta(context.siteState, waitMs, allArpBonuses, alternative, utcDailyEndBufferMs(context.settings), resolveNow(context));
	}
	function isAllArpWorthTheLock(allArpArtifacts, owned, context, waitMs) {
		return allArpLockNetVsFlat(allArpArtifacts, owned, context, waitMs) > 0;
	}
	function bestFlatBonusesForLock(owned, context, waitMs) {
		const size = Math.min(3, owned.length);
		const pinned = pinnedEquippedArtifacts(owned, context.settings, context.siteState, context.snapshot.slotLocks);
		let best;
		let bestArp = Number.NEGATIVE_INFINITY;
		const consider = (combo) => {
			const bonuses = collectBonuses(combo);
			if (bonuses.allArpPct > 0) return;
			const scored = scoreCombo(combo, context, waitMs).weeklyArp;
			if (best && scored <= bestArp) return;
			best = bonuses;
			bestArp = scored;
		};
		for (const combo of combinationsWithPinned(owned, size, pinned)) consider(combo);
		const equipped = currentLoadout(owned);
		if (equipped.length > 0) consider(equipped);
		return best;
	}
	function utcDayBounds(dayStartMs, midnight) {
		return dayStartMs <= 0 ? {
			fromMs: 0,
			untilMs: midnight
		} : {
			fromMs: dayStartMs,
			untilMs: dayStartMs + MS_PER_DAY
		};
	}
	function isAutoClaimForcedIntoLock(dayStartMs, waitMs) {
		return dayStartMs > waitMs && dayStartMs <= waitMs + 864e5;
	}
	function isTimedDailyForcedIntoLock(dayStartMs, waitMs, durationMs, midnight, deadlineBufferMs) {
		const { fromMs, untilMs } = utcDayBounds(dayStartMs, midnight);
		return canCompleteInWearWindow(fromMs, untilMs, waitMs, durationMs) && !canCompleteOutsideWearWindow(fromMs, untilMs, waitMs, durationMs, 864e5, deadlineBufferMs);
	}
	function forcedDailyArpDelta(siteState, waitMs, allArp, flat, deadlineBufferMs, now) {
		const midnight = msUntilNextUtcMidnight(now);
		let delta = 0;
		const twitchDays = [];
		if (twitchWatchRemainingMs(siteState, flat.watchTwitch) > 0) twitchDays.push(0);
		twitchDays.push(midnight, midnight + MS_PER_DAY);
		for (const dayStart of twitchDays) {
			if (dayStart > waitMs + 864e5) continue;
			const isToday = dayStart === 0;
			if (!isTimedDailyForcedIntoLock(dayStart, waitMs, twitchDayDurationMs(flat, siteState, isToday), midnight, deadlineBufferMs)) continue;
			delta += twitchDayArp(allArp, siteState, isToday) - twitchDayArp(flat, siteState, isToday);
		}
		const tosDays = [
			0,
			midnight,
			midnight + MS_PER_DAY
		].filter((dayStart) => (dayStart > 0 || isActivityAvailable(siteState.caps, "timeOnSite")) && isTimedDailyForcedIntoLock(dayStart, waitMs, TIME_ON_SITE_DURATION_MS$2, midnight, deadlineBufferMs));
		if (tosDays.length > 0) delta += tosDays.length * (timeOnSiteDayArp(allArp) - timeOnSiteDayArp(flat));
		const calendarDays = [midnight, midnight + MS_PER_DAY].filter((dayStart) => isAutoClaimForcedIntoLock(dayStart, waitMs));
		if (calendarDays.length > 0) delta += calendarDays.length * (dailyCalendarDayArp(allArp) - dailyCalendarDayArp(flat));
		const questDays = [
			0,
			midnight,
			midnight + MS_PER_DAY
		].filter((dayStart) => {
			const isTodayDue = dayStart === 0 && isActivityAvailable(siteState.caps, "dailyQuests");
			return (dayStart !== 0 || isTodayDue) && isTimedDailyForcedIntoLock(dayStart, waitMs, 0, midnight, deadlineBufferMs);
		});
		for (const dayStart of questDays) {
			const onDay = new Date(now + dayStart);
			delta += dailyQuestDayArp(allArp, onDay) - dailyQuestDayArp(flat, onDay);
		}
		return delta;
	}
	function resolveDeferredAllArp(owned, context) {
		const event = context.siteState.communityEvent;
		if (!event?.isLive || !canEarnCommunityEventArp(event) || hasAllArpEffect(currentLoadout(owned))) return;
		const artifacts = unconstrainedAllArpCombo(owned);
		if (!artifacts) return;
		const waitMs = allArpEquipWaitMs(owned, context.settings, context.snapshot.slotLocks, resolveNow(context));
		if (waitMs === void 0 || waitMs <= 0) return;
		const waiting = waitingCommunityMilestones(event);
		const next = waiting[0];
		if (next === void 0) return;
		const nextTarget = next.communityHoursRequired;
		const nextEta = nextTarget === void 0 ? void 0 : estimateCommunityUnlockAt(event, nextTarget);
		const later = nextEta === void 0 || nextEta.etaMs < waitMs ? waiting.slice(1) : waiting;
		const firstLater = later[0];
		if (firstLater === void 0) return;
		const laterTarget = firstLater.communityHoursRequired;
		const laterEta = laterTarget === void 0 ? void 0 : estimateCommunityUnlockAt(event, laterTarget);
		const unlock = { arpReward: later.reduce((sum, milestone) => sum + milestone.arpReward, 0) };
		if (laterTarget !== void 0) unlock.targetHours = laterTarget;
		if (laterEta !== void 0) unlock.etaMs = laterEta.etaMs;
		return isAllArpWorthTheLock(artifacts, owned, context, waitMs) ? {
			waitMs,
			artifacts,
			unlock
		} : void 0;
	}
	function isExtraSteamWorthDisplacedDailies(best, steam, remainingQuests) {
		const extra = (steam.steamQuestsFlat - best.steamQuestsFlat) * remainingQuests;
		if (extra <= 0) return false;
		return extra > Math.max(0, best.watchTwitchFlat - steam.watchTwitchFlat) + Math.max(0, best.dailyCalendarFlat - steam.dailyCalendarFlat);
	}
	function resolveDeferredFlats(owned, context, best) {
		if (!best || best.allArpPct <= 0 || !hasKnownBoostThenFlatsLumps(context)) return;
		const flatBest = findBestComboBy(owned, context, (combo) => combo.weeklyArp, (combo) => combo.allArpPct <= 0);
		if (!flatBest) return;
		const equipped = currentLoadout(owned);
		if (isSameLoadout$1(flatBest.artifacts, equipped) || isSameLoadout$1(flatBest.artifacts, best.artifacts)) return;
		if (scoreBoostThenFlatsSchedule(best, flatBest) <= flatBest.weeklyArp) return;
		const boostEnd = boostPhaseEndMs(best, owned, context);
		if (boostEnd === void 0) return;
		const now = resolveNow(context);
		const flatWait = comboEquipWaitMs(flatBest.artifacts, owned, context.settings, context.snapshot.slotLocks, now);
		return {
			waitMs: Math.max(boostEnd, flatWait),
			artifacts: flatBest.artifacts
		};
	}
	function resolveDeferredSteam(owned, context, best) {
		if (!isActivityPending(context.siteState.caps, "steamQuests")) return;
		const remaining = scrapedRemainingSteamQuestRewards(context.siteState);
		if (!remaining || remaining.length === 0) return;
		const steam = findBestSteamCombo(owned, context);
		if (!steam || steam.steamQuestsFlat <= 0) return;
		const equipped = currentLoadout(owned);
		if (isSameLoadout$1(steam.artifacts, equipped)) return;
		if (best && isSameLoadout$1(steam.artifacts, best.artifacts)) return;
		if (collectBonuses(equipped).steamQuests >= steam.steamQuestsFlat) return;
		if (best && !isExtraSteamWorthDisplacedDailies(best, steam, remaining.length)) return;
		const now = resolveNow(context);
		let waitMs = comboEquipWaitMs(steam.artifacts, owned, context.settings, context.snapshot.slotLocks, now);
		if (best) waitMs = Math.max(waitMs, comboEquipWaitMs(best.artifacts, owned, context.settings, context.snapshot.slotLocks, now) + COOLDOWN_MS);
		return isWeeklyForcedIntoLock(msUntilNextSteamQuestWeek(now), waitMs) ? void 0 : {
			waitMs,
			artifacts: steam.artifacts
		};
	}
	function comboTieBreakDelta(scored, best, equipped) {
		if (scored.allArpPct !== best.allArpPct) return scored.allArpPct - best.allArpPct;
		const isScoredEquipped = isSameLoadout$1(scored.artifacts, equipped);
		if (isScoredEquipped === isSameLoadout$1(best.artifacts, equipped)) return 0;
		return isScoredEquipped ? 1 : -1;
	}
	function findBestComboBy(owned, context, primary, isEligible) {
		if (owned.length === 0) return;
		const size = Math.min(3, owned.length);
		const equipped = currentLoadout(owned);
		const pinned = pinnedEquippedArtifacts(owned, context.settings, context.siteState, context.snapshot.slotLocks);
		let best;
		let bestPrimary = Number.NEGATIVE_INFINITY;
		for (const combo of combinationsWithPinned(owned, size, pinned)) {
			const scored = scoreCombo(combo, context);
			if (!isEligible(scored)) continue;
			const score = primary(scored);
			if (!(!best || score > bestPrimary || score === bestPrimary && scored.totalScore > best.totalScore || score === bestPrimary && scored.totalScore === best.totalScore && comboTieBreakDelta(scored, best, equipped) > 0)) continue;
			best = scored;
			bestPrimary = score;
		}
		return best;
	}
	function findBestAllArpCombo(owned, context) {
		return findBestComboBy(owned, context, (combo) => combo.allArpPct, (combo) => combo.allArpPct > 0);
	}
	function findBestSteamCombo(owned, context) {
		return findBestComboBy(owned, context, (combo) => combo.steamQuestsFlat, (combo) => combo.steamQuestsFlat > 0);
	}
	function findBestMarketDiscountCombo(owned, context) {
		return findBestComboBy(owned, context, (combo) => combo.marketDiscountPct, (combo) => combo.marketDiscountPct > 0);
	}
	function hasMarketDiscount(combo) {
		return combo !== void 0 && combo.artifacts.length > 0 && combo.marketDiscountPct >= .1;
	}
	function hasMarketDiscountArtifacts(artifacts) {
		if (!artifacts || artifacts.length === 0) return false;
		return collectBonuses(artifacts).marketDiscountPct >= VAULT_PRIORITY_DISCOUNT_PCT;
	}
	function isMonthlyMetaEligible(artifact) {
		const family = getArtifactById(artifact.familyId);
		if (!family || family.effectUnit === "cosmetic" || family.effectType === ArtifactEffectType.None) return false;
		if (family.effectType === ArtifactEffectType.AllArpPct && getNumericEffect(family, artifact.tier) < 0) return false;
		return true;
	}
	function bestOwnedOfFamily(owned, familyId, usedIds) {
		return owned.filter((artifact) => artifact.familyId === familyId && !usedIds.has(artifact.instanceId) && isMonthlyMetaEligible(artifact)).toSorted((left, right) => right.tier - left.tier)[0];
	}
	function findMonthlyMetaCombo(owned, context) {
		const { standing, fillOrder } = monthlyMetaStandingFamilies(new Set(owned.map((artifact) => artifact.familyId)));
		const picked = [];
		const usedIds = new Set();
		const tryAddFamily = (familyId) => {
			if (picked.length >= 3) return;
			const artifact = bestOwnedOfFamily(owned, familyId, usedIds);
			if (!artifact) return;
			picked.push(artifact);
			usedIds.add(artifact.instanceId);
		};
		for (const familyId of standing) tryAddFamily(familyId);
		for (const familyId of fillOrder) tryAddFamily(familyId);
		return picked.length === 0 ? void 0 : scoreCombo(picked, context);
	}
	function suggestDailySwap(best, current) {
		if (!current || current.artifacts.length < 3) return;
		const currentIds = new Set(current.artifacts.map((a) => a.instanceId));
		const bestIds = new Set(best.artifacts.map((a) => a.instanceId));
		const toUnequip = current.artifacts.find((a) => !bestIds.has(a.instanceId));
		const toEquip = best.artifacts.find((a) => !currentIds.has(a.instanceId));
		if (!toUnequip || !toEquip) return;
		return {
			unequip: toUnequip,
			equip: toEquip,
			reason: `Swap ${toUnequip.displayName} → ${toEquip.displayName} for +${best.totalScore - current.totalScore} estimated ARP in the next 24h swap window`
		};
	}
	function earliestSlotUnlockMs(context, now = Date.now()) {
		const slotLocks = context.snapshot.slotLocks;
		const remaining = [
			1,
			2,
			3
		].map((position) => {
			const equipped = context.snapshot.artifacts.find((artifact) => artifact.equippedPosition === position);
			return showroomCooldownRemainingMs(context.settings, position, {
				now,
				...slotLocks && { slotLocks },
				...typeof equipped?.slotLocked === "boolean" && { equippedSlotLocked: equipped.slotLocked }
			});
		});
		return now + Math.min(...remaining);
	}
	function dismissedVaultGuard(arpBest, cycleId) {
		return {
			best: arpBest,
			vaultDiscount: {
				cycleId,
				dismissed: true
			}
		};
	}
	function suggestVaultDiscount(best, discountCombo, note, cycleId) {
		const vaultDiscount = {
			cycleId,
			note,
			dismissed: false
		};
		return discountCombo && !isSameLoadout$1(best.artifacts, discountCombo.artifacts) ? {
			best,
			marketDiscountLoadout: discountCombo,
			vaultDiscount
		} : {
			best,
			vaultDiscount
		};
	}
	function resolvePreOpenVaultDiscount(arpBest, current, discountCombo, context, cycleId, now) {
		const opensAt = gameVaultOpensAtMs(context.siteState);
		if (opensAt === void 0) return { best: arpBest };
		const eta = formatCommunityEta(Math.max(0, opensAt - now));
		const swapAt = earliestSlotUnlockMs(context, now);
		if (current !== void 0 && isSameLoadout$1(arpBest.artifacts, current.artifacts)) {
			if (!willMissDiscountEquipBeforeOpen(swapAt, context.siteState, now)) return { best: arpBest };
			return {
				best: arpBest,
				vaultDiscount: {
					cycleId,
					dismissed: false,
					note: `Slots locked past Game Vault open (${eta}) — market-discount may not be equippable in time.`
				}
			};
		}
		if (!willMissDiscountEquipBeforeOpen(swapAt + 864e5, context.siteState, now)) return { best: arpBest };
		if (current && hasMarketDiscount(current)) return suggestVaultDiscount(current, discountCombo, `Keep market-discount equipped until Game Vault opens (${eta}) — swapping now would lock slots past open.`, cycleId);
		return discountCombo ? suggestVaultDiscount(discountCombo, discountCombo, `Equip market-discount before Game Vault opens (${eta}) — a 24h ARP swap would still be locked at open.`, cycleId) : { best: arpBest };
	}
	function resolveOpenVaultDiscount(arpBest, current, discountCombo, context, cycleId, now) {
		if (current && hasMarketDiscount(current)) return suggestVaultDiscount(current, discountCombo, "Keep market-discount equipped — Game Vault stock can run out, and a 24h swap would miss the discount.", cycleId);
		if (!discountCombo) return { best: arpBest };
		return suggestVaultDiscount(discountCombo, discountCombo, earliestSlotUnlockMs(context, now) <= now ? "Equip market-discount before claiming Game Vault (eligible stock can run out). Logout/relogin after." : "Slots locked — Game Vault stock may run out before you can equip market-discount.", cycleId);
	}
	function resolveVaultDiscountBest(arpBest, current, discountCombo, context, now = Date.now()) {
		const cycleId = gameVaultCycleId(context.siteState);
		if (cycleId && context.settings.vaultDiscountDismissedCycle === cycleId) return dismissedVaultGuard(arpBest, cycleId);
		if (!arpBest || hasMarketDiscount(arpBest)) return { best: arpBest };
		const discountPct = comboMarketDiscountPct(discountCombo);
		if (discountPct < .1) return { best: arpBest };
		const projectedArp = projectedRedeemableArp(context, arpBest, current, discountCombo);
		if (hasPostedListPriceVaultGames(context.siteState) && !canAffordAnyVaultOffer(context.siteState, discountPct, projectedArp)) return { best: arpBest };
		if (isGameVaultDiscountWindow(context.siteState, now)) return resolveOpenVaultDiscount(arpBest, current, discountCombo, context, cycleId ?? "open", now);
		const opensAt = gameVaultOpensAtMs(context.siteState);
		return opensAt !== void 0 && opensAt > now ? resolvePreOpenVaultDiscount(arpBest, current, discountCombo, context, cycleId ?? context.siteState.gameVaultOpensAt ?? "upcoming", now) : { best: arpBest };
	}
	function applyMarketplaceDiscountPriority(guarded, arpBest, current, discountCombo, context, now = Date.now()) {
		const qualifyingDiscount = hasMarketDiscount(discountCombo) ? discountCombo : void 0;
		const marketDiscountLoadout = qualifyingDiscount ?? guarded.marketDiscountLoadout;
		const withLoadout = marketDiscountLoadout ? {
			...guarded,
			marketDiscountLoadout
		} : { ...guarded };
		if (!context.settings.marketplaceDiscountPriorityPending) return withLoadout;
		if (!qualifyingDiscount) return {
			...withLoadout,
			marketplaceDiscountPriority: {
				pending: true,
				note: "Marketplace discount prioritization needs a ≥10% discount set (e.g. Stanley Excavation or Light Warping Platinum).",
				arpDelta: 0
			}
		};
		const arpDelta = Math.max(0, (arpBest?.weeklyArp ?? 0) - qualifyingDiscount.weeklyArp);
		const arpLossLines = arpBest && arpDelta > 0 ? lockWindowArpLossLines(arpBest, qualifyingDiscount) : [];
		const discountPct = Math.round(comboMarketDiscountPct(qualifyingDiscount) * 100);
		const deltaNote = arpDelta > 0 ? ` About ${String(arpDelta)} ARP less than your ARP-optimal set over the next 24h lock — see activity breakdown. Finish non-delayable dailies first when marked, and delay Steam Quests until after the swap when possible.` : " Lock-window ARP is similar to your best set.";
		if (current && hasMarketDiscount(current)) {
			const wornPct = Math.round(comboMarketDiscountPct(current) * 100);
			return {
				...withLoadout,
				best: current,
				marketDiscountLoadout: qualifyingDiscount,
				marketplaceDiscountPriority: {
					pending: true,
					note: `${String(wornPct)}% market-discount already equipped — you have ~24h to buy. Prioritization will clear.`,
					arpDelta,
					...arpLossLines.length > 0 && { arpLossLines },
					alreadyEquipped: true
				}
			};
		}
		const unlockAt = earliestSlotUnlockMs(context, now);
		if (!(unlockAt <= now)) {
			const unlockEta = formatCommunityEta(unlockAt - now);
			return {
				...withLoadout,
				best: qualifyingDiscount,
				marketDiscountLoadout: qualifyingDiscount,
				marketplaceDiscountPriority: {
					pending: true,
					note: `Marketplace discount prioritization armed — equip ${String(discountPct)}% discount when slots unlock (${unlockEta}).${deltaNote}`,
					arpDelta,
					...arpLossLines.length > 0 && { arpLossLines },
					slotsLocked: true
				}
			};
		}
		return {
			...withLoadout,
			best: qualifyingDiscount,
			marketDiscountLoadout: qualifyingDiscount,
			marketplaceDiscountPriority: {
				pending: true,
				note: `Equip ${String(discountPct)}% market-discount now to shop — switch clears after equip; then you have 24h to buy.${deltaNote}`,
				arpDelta,
				...arpLossLines.length > 0 && { arpLossLines }
			}
		};
	}
	function appendBattlePassNotes(notes, owned, equipped, context) {
		const bp = context.siteState.battlePass;
		const readyArp = battlePassClaimableArp(bp);
		if (!bp || readyArp <= 0) return;
		const hasOwnedAllArp = hasInventoryAllArp(owned);
		const hasAllArpOn = hasAllArpEffect(equipped);
		if (hasOwnedAllArp && !hasAllArpOn) {
			if (shouldDeferBattlePassForContext(context)) return;
			notes.push(`Claim ${readyArp} Battle Pass ARP Boost(s) now — Battle Pass ends before All-ARP% can be equipped.`);
			return;
		}
		if (hasAllArpOn) {
			notes.push(`Claim ${readyArp} Battle Pass ARP Boost(s) now — All-ARP% is equipped.`);
			return;
		}
		notes.push(`You have ${readyArp} Battle Pass ARP Boost(s) ready to claim.`);
	}
	function appendCommunityEventNotes(notes, owned, equipped, context) {
		const event = context.siteState.communityEvent;
		if (!event?.isLive || !canEarnCommunityEventArp(event)) return;
		const breakdown = breakDownCommunityEventPending(event);
		if (breakdown.pendingCount <= 0 && nextLockedCommunityArpMilestone(event) === void 0) return;
		const summary = describeCommunityEventPendingNote(event, breakdown);
		const hasAllArpOwned = hasInventoryAllArp(owned);
		const hasAllArpOn = hasAllArpEffect(equipped);
		if (hasAllArpOwned && !hasAllArpOn && breakdown.waitingPersonalArp > 0) {
			notes.push(`${summary} — equip All-ARP% first.`);
			return;
		}
		if (hasAllArpOwned && !hasAllArpOn && communityEventArpInSwapWindow(context.siteState) > 0 && resolveDeferredAllArp(owned, context) === void 0) {
			notes.push(summary);
			return;
		}
		if (hasAllArpOwned && !hasAllArpOn && breakdown.waitingCommunityArp > 0) {
			const deferred = resolveDeferredAllArp(owned, context);
			if (deferred) {
				const hours = deferred.unlock.targetHours === void 0 ? "" : ` before ${deferred.unlock.targetHours.toLocaleString()}h`;
				notes.push(`${summary} — hold this loadout; All-ARP% in ${formatCommunityEta(deferred.waitMs)}${hours} (${formatCommunityEventArp(deferred.unlock.arpReward)}).`);
				return;
			}
			notes.push(`${summary} — consider All-ARP%.`);
			return;
		}
		notes.push(summary);
	}
	function describeCommunityEventPendingNote(event, breakdown) {
		if (breakdown.waitingPersonalArp > 0) return `${formatCommunityEventArp(breakdown.waitingPersonalArp)} unlocked by community`;
		if (breakdown.waitingCommunityArp > 0) return describeWaitingCommunityArpLine(event, breakdown.waitingCommunityArp);
		const nextLocked = nextLockedCommunityArpMilestone(event);
		if (nextLocked) return describeWaitingCommunityArpLine(event, nextLocked.arpReward);
		return breakdown.imminentArp > 0 ? `${formatCommunityEventArp(breakdown.imminentArp)} unlocked — not awarded yet` : `${formatCommunityEventArp(event.pendingArp)} still open`;
	}
	function isOwnedArtifactOffer(offer, ownedFamilyIds) {
		const resolved = resolveArtifactByDisplayName(offer.name);
		return resolved !== void 0 && ownedFamilyIds.has(resolved.definition.id);
	}
	function appendMarketplaceFragmentNotes(notes, owned, equipped, best, discountCombo, context) {
		const now = resolveNow(context);
		const discountPct = Math.max(comboMarketDiscountPct(discountCombo), comboMarketDiscountPct(best), collectBonuses(equipped).marketDiscountPct);
		const availableArp = projectedRedeemableArp(context, best, discountCombo);
		const ownedFamilyIds = new Set(owned.map((artifact) => artifact.familyId));
		const offer = primaryExpiringFragmentOffer(context.siteState, {
			discountPct,
			...availableArp !== void 0 && { availableArp },
			now,
			shouldSkip: (candidate) => isOwnedArtifactOffer(candidate, ownedFamilyIds)
		});
		if (!offer) return;
		const endsAt = fragmentOfferEndsAtMs(offer);
		if (endsAt === void 0) return;
		const eta = formatCommunityEta(Math.max(0, endsAt - now));
		const payArp = vaultPayArp(offer.price, discountPct);
		const hasDiscountSet = hasMarketDiscount(discountCombo) || discountPct >= .1;
		const discountLabel = discountPct > 0 ? `${String(Math.round(discountPct * 100))}% off → ${String(payArp)} ARP` : `${String(offer.price)} ARP`;
		if (hasDiscountSet && isGameVaultDiscountWindow(context.siteState, now)) {
			notes.push(`Marketplace: buy ${offer.name} before ${eta} (${discountLabel}) — Game Vault is open; group the claim with your market-discount window.`);
			return;
		}
		const opensAt = gameVaultOpensAtMs(context.siteState);
		if (hasDiscountSet && opensAt !== void 0 && opensAt > now && opensAt < endsAt) {
			const vaultEta = formatCommunityEta(opensAt - now);
			notes.push(`Marketplace: ${offer.name} ends in ${eta} (${discountLabel}) — Game Vault opens in ${vaultEta}; buy with vault discount gear if you can wait.`);
			return;
		}
		const unlockAt = earliestSlotUnlockMs(context, now);
		if (hasDiscountSet && endsAt <= unlockAt) {
			notes.push(`Marketplace: ${offer.name} ends in ${eta} (${discountLabel}) before slots unlock for discount gear — use marketplace discount prioritization or buy without the discount.`);
			return;
		}
		if (hasDiscountSet && opensAt !== void 0 && opensAt > endsAt) {
			notes.push(`Marketplace: ${offer.name} ends in ${eta} (${discountLabel}) before Game Vault opens — equip market-discount (or turn on prioritization) if you want the savings.`);
			return;
		}
		notes.push(`Marketplace: buy ${offer.name} before ${eta} if you want it (${discountLabel}).`);
	}
	function collectNotes(owned, equipped, best, context, discountCombo) {
		const notes = [];
		appendBattlePassNotes(notes, owned, equipped, context);
		appendCommunityEventNotes(notes, owned, equipped, context);
		appendMarketplaceFragmentNotes(notes, owned, equipped, best, discountCombo, context);
		if (isActivityPending(context.siteState.caps, "steamQuests") && equipped.length > 0) {
			const currentSteam = collectBonuses(equipped).steamQuests;
			const ownedSteam = Math.max(currentSteam, best?.steamQuestsFlat ?? 0, ...owned.map((artifact) => collectBonuses([artifact]).steamQuests));
			if (best && best.steamQuestsFlat < currentSteam && isWeeklyForcedIntoLock(msUntilNextSteamQuestWeek(resolveNow(context)), 0)) notes.push(`Steam Quests still look unfinished — finish them before swapping away from your +${currentSteam} Steam Quests bonus (equip before starting quests).`);
			else if (currentSteam === 0 && ownedSteam > 0) notes.push("Equip a Steam Quests artifact before starting any quest — Control Center still shows 15/25; real ARP is on the ARP Log.");
		}
		return notes;
	}
	function resolveActivePolicy(settings, siteState, nowMs) {
		if (settings.marketplaceDiscountPriorityPending) return marketplaceDiscountArtifactPolicy;
		const cycleId = gameVaultCycleId(siteState);
		if (cycleId && settings.vaultDiscountDismissedCycle !== cycleId) {
			const isOpen = isGameVaultDiscountWindow(siteState, nowMs);
			const opensAt = gameVaultOpensAtMs(siteState);
			if (isOpen || !isOpen && opensAt !== void 0 && opensAt > nowMs) return gameVaultDiscountArtifactPolicy;
		}
		return lifetimeArpArtifactPolicy;
	}
	function comboLoadoutKey(combo) {
		return combo.artifacts.map((a) => a.instanceId).toSorted((a, b) => a - b).join(",");
	}
	function pickBestCandidate(policy, ...combos) {
		const seen = new Set();
		let best;
		for (const combo of combos) {
			if (!combo) continue;
			const key = comboLoadoutKey(combo);
			if (seen.has(key)) continue;
			seen.add(key);
			if (best === void 0 || policy.loadoutObjective(combo) > policy.loadoutObjective(best)) best = combo;
		}
		return best;
	}
	function selectBestUnderPolicy(policy, arpBest, current, discountCombo, context, now) {
		if (policy.id === "lifetimeArp") {
			const marketDiscountLoadout = hasMarketDiscount(discountCombo) ? discountCombo : void 0;
			return marketDiscountLoadout ? {
				best: arpBest,
				marketDiscountLoadout
			} : { best: arpBest };
		}
		const selectedBest = pickBestCandidate(policy, arpBest, discountCombo, current);
		if (policy.id === "gameVaultDiscount") {
			const vaultGuarded = resolveVaultDiscountBest(arpBest, current, discountCombo, context, now);
			const resolvedBest = vaultGuarded.best !== void 0 && arpBest !== void 0 && vaultGuarded.best !== arpBest ? selectedBest : vaultGuarded.best;
			const withSelected = {
				...vaultGuarded,
				best: resolvedBest
			};
			if (discountCombo && !withSelected.marketDiscountLoadout && hasMarketDiscount(discountCombo)) return {
				...withSelected,
				marketDiscountLoadout: discountCombo
			};
			return withSelected;
		}
		return {
			...applyMarketplaceDiscountPriority(resolveVaultDiscountBest(arpBest, current, discountCombo, context, now), arpBest, current, discountCombo, context, now),
			best: selectedBest
		};
	}
	function dedicatedBattlePassAllArpWaitMs(owned, context, best, allArpArtifacts, nowMs) {
		const directWait = allArpEquipWaitMs(owned, context.settings, context.snapshot.slotLocks, nowMs) ?? 0;
		if (!best || best.allArpPct > 0 || isSameLoadout$1(best.artifacts, allArpArtifacts)) return directWait;
		return comboEquipWaitMs(best.artifacts, owned, context.settings, context.snapshot.slotLocks, nowMs) + COOLDOWN_MS;
	}
	function isDedicatedBattlePassAllArpWorthIt(owned, context, best, allArpLoadout, hasPiggybackAllArp, nowMs) {
		const readyBoosts = battlePassClaimableArp(context.siteState.battlePass);
		const artifacts = allArpLoadout?.artifacts;
		const allArpPct = allArpLoadout?.allArpPct ?? 0;
		if (!artifacts || allArpPct <= 0 || readyBoosts <= 0) return false;
		if (hasPiggybackAllArp) return false;
		const waitMs = dedicatedBattlePassAllArpWaitMs(owned, context, best, artifacts, nowMs);
		const flatArtifacts = best && best.allArpPct <= 0 ? best.artifacts : void 0;
		const allArpWindow = scoreCombo(artifacts, context, waitMs).weeklyArp;
		return isAllArpLockWorthBattlePassBoost(allArpPct, readyBoosts, allArpWindow - (flatArtifacts ? scoreCombo(flatArtifacts, context, waitMs).weeklyArp : allArpWindow));
	}
	function withPreloadNextUtcDay(result, preloaded) {
		const best = result.best;
		if (!preloaded || !best || !isSameLoadout$1(best.artifacts, preloaded.artifacts)) return result;
		result.preloadNextUtcDay = true;
		if (!result.dailySwap) return result;
		result.dailySwap = {
			...result.dailySwap,
			reason: `Swap ${result.dailySwap.unequip.displayName} → ${result.dailySwap.equip.displayName} now so the 24h lock is already running at 00:00 UTC`
		};
		return result;
	}
	function optimize(context) {
		const owned = resolveOwnedList(context);
		if (owned.length === 0) return {
			best: void 0,
			current: void 0,
			alternatives: [],
			activePolicyId: "lifetimeArp",
			upgrades: [],
			dailySwap: void 0,
			notes: ["No owned artifacts known yet — inventory could not be loaded automatically. Open the optimizer again in a moment, or expand Advanced / manual overrides."],
			hasAllArpOwned: false,
			hasAllArpEquipped: false
		};
		const upgrades = suggestUpgrades(owned, context.settings.manualFragments ?? context.snapshot.fragments);
		const arpBest = findBestCombo(owned, context);
		const equipped = currentLoadout(owned);
		const current = equipped.length > 0 ? scoreCombo(equipped, context) : void 0;
		const preloaded = resolvePreloadNextUtcDayBest(owned, context, arpBest);
		const allArpLoadout = findBestAllArpCombo(owned, context);
		const discountCombo = findBestMarketDiscountCombo(owned, context);
		const now = resolveNow(context);
		const policy = resolveActivePolicy(context.settings, context.siteState, now);
		const guarded = selectBestUnderPolicy(policy, preloaded ?? arpBest, current, discountCombo, context, now);
		const best = guarded.best;
		const monthlyMetaLoadout = findMonthlyMetaCombo(owned, context);
		const alternatives = [];
		if (owned.length >= 3) {
			const scored = combinationsWithPinned(owned, 3, pinnedEquippedArtifacts(owned, context.settings, context.siteState, context.snapshot.slotLocks)).map((combo) => scoreCombo(combo, context)).toSorted((left, right) => right.weeklyArp - left.weeklyArp);
			alternatives.push(...scored.slice(0, 5));
		}
		const marketDiscountLoadout = guarded.marketDiscountLoadout;
		if (marketDiscountLoadout && alternatives.every((combo) => !isSameLoadout$1(combo.artifacts, marketDiscountLoadout.artifacts))) alternatives.push(marketDiscountLoadout);
		const deferredAllArp = resolveDeferredAllArp(owned, context);
		const deferredFlats = resolveDeferredFlats(owned, context, best);
		const deferredSteam = resolveDeferredSteam(owned, context, best);
		const shouldDeferBattlePassClaims = shouldDeferBattlePassForContext(context);
		const notes = collectNotes(owned, equipped, best, context, discountCombo);
		const result = {
			best,
			current,
			alternatives,
			activePolicyId: policy.id,
			upgrades,
			dailySwap: best ? suggestDailySwap(best, current) : void 0,
			notes,
			hasAllArpOwned: hasInventoryAllArp(owned),
			hasAllArpEquipped: hasAllArpEffect(equipped),
			deferBattlePassClaims: shouldDeferBattlePassClaims
		};
		attachOptionalOptimizeFields(result, {
			owned,
			context,
			best,
			allArpLoadout,
			deferredAllArp,
			deferredFlats,
			deferredSteam,
			marketDiscountLoadout,
			monthlyMetaLoadout,
			vaultDiscount: guarded.vaultDiscount,
			marketplaceDiscountPriority: guarded.marketplaceDiscountPriority,
			nowMs: now
		});
		return withPreloadNextUtcDay(result, preloaded);
	}
	function attachOptionalOptimizeFields(result, options) {
		if (isDedicatedBattlePassAllArpWorthIt(options.owned, options.context, options.best, options.allArpLoadout, options.deferredAllArp !== void 0, options.nowMs)) result.worthDedicatedAllArpForBattlePass = true;
		if (options.context.snapshot.slotLocks) result.slotLocks = options.context.snapshot.slotLocks;
		if (options.allArpLoadout) result.allArpLoadout = options.allArpLoadout;
		if (options.deferredAllArp) result.deferredAllArp = options.deferredAllArp;
		if (options.deferredFlats) result.deferredFlats = options.deferredFlats;
		if (options.deferredSteam) result.deferredSteam = options.deferredSteam;
		if (options.marketDiscountLoadout) result.marketDiscountLoadout = options.marketDiscountLoadout;
		if (options.monthlyMetaLoadout) result.monthlyMetaLoadout = options.monthlyMetaLoadout;
		if (options.vaultDiscount) result.vaultDiscount = options.vaultDiscount;
		if (options.marketplaceDiscountPriority) result.marketplaceDiscountPriority = options.marketplaceDiscountPriority;
	}
	function breakdownLabel$1(key) {
		return BREAKDOWN_LABELS$1[key] ?? key;
	}
	function formatArpLossBreakdownLines$1(lines) {
		return lines.map((line) => {
			const sign = line.delta > 0 ? "−" : "+";
			return `${breakdownLabel$1(line.key)}: ${String(line.from)} → ${String(line.to)} (${sign}${String(Math.abs(line.delta))})`;
		});
	}
	function actionUrgency(partial) {
		const urgency = {
			kind: partial.kind,
			readyAtMs: partial.readyAtMs,
			durationMs: partial.durationMs
		};
		if (partial.deadlineMs !== void 0) urgency.deadlineMs = partial.deadlineMs;
		if (partial.arp !== void 0) urgency.arp = partial.arp;
		if (partial.chain !== void 0) urgency.chain = partial.chain;
		return urgency;
	}
	function plannedWearForResets(result, swapWaitMs) {
		const deferred = result.deferredAllArp;
		if (deferred && deferred.waitMs > 0 && deferred.artifacts.length > 0) return {
			stats: activityStatsForArtifacts(deferred.artifacts),
			waitMs: deferred.waitMs
		};
		const flats = result.deferredFlats;
		if (flats && flats.artifacts.length > 0) return {
			stats: activityStatsForArtifacts(flats.artifacts),
			waitMs: flats.waitMs
		};
		const steam = result.deferredSteam;
		if (steam && steam.artifacts.length > 0) return {
			stats: activityStatsForArtifacts(steam.artifacts),
			waitMs: steam.waitMs
		};
		const best = result.best;
		const current = result.current;
		if (best && best.allArpPct > (current?.allArpPct ?? 0) && swapWaitMs > 0) return {
			stats: activityStatsForArtifacts(best.artifacts),
			waitMs: swapWaitMs
		};
	}
	function loadoutStats(combo) {
		if (!combo) return;
		if ("artifacts" in combo && combo.artifacts.length > 0) return activityStatsForArtifacts(combo.artifacts);
		return "timeOnSiteFlat" in combo ? combo : void 0;
	}
	function comboBonusForActivity(combo, key) {
		if (!combo) return 0;
		switch (key) {
			case "steamQuests": return combo.steamQuestsFlat;
			case "watchTwitch": return combo.watchTwitchFlat;
			case "discordPoll": return combo.discordPollFlat;
			case "timeOnSite": return loadoutStats(combo)?.timeOnSiteFlat ?? 0;
			default: return 0;
		}
	}
	function activityWindowArp(combo, key, siteState, nowMs = Date.now()) {
		const stats = loadoutStats(combo);
		const allArpPct = stats?.allArpPct ?? combo?.allArpPct ?? 0;
		switch (key) {
			case "watchTwitch": {
				const twitchFlat = stats?.watchTwitchFlat ?? comboBonusForActivity(combo, key);
				return (siteState === void 0 ? BASE_ACTIVITY.watchTwitchBasePerDay + twitchFlat : twitchWatchRemainingMs(siteState, twitchFlat) / MS_PER_MINUTE) * (1 + allArpPct);
			}
			case "dailyQuests": return dailyQuestDayArp({ allArpPct }, new Date(nowMs));
			case "timeOnSite": return timeOnSiteDayArp({
				allArpPct,
				timeOnSite: stats?.timeOnSiteFlat ?? 0
			});
			case "steamQuests": {
				const bases = siteState ? remainingSteamQuestRewards(siteState) : [...BASE_ACTIVITY.steamQuestBases];
				const flat = stats?.steamQuestsFlat ?? comboBonusForActivity(combo, key);
				return (bases.reduce((sum, value) => sum + value, 0) + flat * bases.length) * (1 + allArpPct);
			}
			case "discordPoll": {
				const flat = comboBonusForActivity(combo, key);
				return (BASE_ACTIVITY.discordPollBase + flat) * (1 + allArpPct);
			}
			default: return 0;
		}
	}
	function bonusForActivityPhase(phase, currentBonus, bestBonus, afterNowBonus = 0) {
		if (phase === "after") return bestBonus;
		if (phase === "afterNow") return afterNowBonus;
		return phase === "before" ? currentBonus : 0;
	}
	function isUtcDailyActivity(key) {
		return UTC_DAILY_KEYS.has(key);
	}
	function activityDurationMs(key, watchRemainingMs) {
		if (key === "watchTwitch") return Math.max(0, watchRemainingMs);
		return key === "timeOnSite" ? TIME_ON_SITE_DURATION_MS : 0;
	}
	function twitchFullDayMs(stats, siteState) {
		return ((siteState.watchTwitch?.capArp ?? BASE_ACTIVITY.watchTwitchBasePerDay) + comboBonusForActivity(stats, "watchTwitch")) * 6e4;
	}
	function isActivityEnabled$1(settings, key) {
		return settings.activities[key].enabled;
	}
	function phaseChain(phase) {
		return phase === "afterNow" || phase === "after" ? "after" : "before";
	}
	function twitchActivityLabel(options) {
		if (options.phase === "after" || options.phase === "afterNow") return "Watch Twitch";
		if (options.phase === "before" && options.waitMs > 0 && !canFinishTwitchAfterUnlock(options.waitMs, options.watchRemainingMs, options.utcDailyEndBufferMs, options.nowMs)) return "Watch Twitch now";
		const swapPart = options.beforeSwap ? " before swapping" : "";
		return options.utcDeadline ? `Watch Twitch${swapPart} (${utcResetDeadlineLabel(new Date(options.nowMs))})` : `Watch Twitch${swapPart}`;
	}
	function twitchArpReason(options) {
		const arp = Math.round(options.watchRemainingMs / 6e4 * (1 + options.allArpPct));
		if (arp <= 0) return;
		if (options.upcomingReset === "utc") return { text: `+${String(arp)} ARP after 00:00 UTC` };
		if (options.phase === "after" && options.waitMs > 0) {
			const left = msAfterUnlockBeforeReset(options.waitMs, options.nowMs);
			if (left > 0) return { text: `+${String(arp)} ARP (fits in ${formatMs(left)} before reset)` };
		}
		return { text: `+${String(arp)} ARP` };
	}
	function discordPollActivityLabel(bonus, options) {
		if (options.phase === "after") return "Vote Discord Poll";
		const bonusPart = bonus > 0 ? ` (+${String(bonus)} equipped bonus)` : "";
		const nextPost = formatMs(msUntilNextDiscordPollPost(new Date(options.nowMs)));
		if (options.phase === "before") return `Vote Discord Poll now — next post in ${nextPost}${bonusPart}`;
		return `Vote Discord Poll${options.beforeSwap ? " before swapping" : ""}${bonusPart}`;
	}
	function steamQuestCountLabel(count) {
		if (count === 1) return "1 Steam Quest";
		return count > 1 ? `${String(count)} Steam Quests` : "Steam Quest(s)";
	}
	function steamQuestsActivityLabel(bonus, options) {
		const bonusPart = bonus > 0 ? ` (+${String(bonus)} equipped bonus)` : "";
		const beforePart = options.beforeSwap ? " before swapping" : "";
		return `Complete ${steamQuestCountLabel(options.pendingCount)}${beforePart}${bonusPart}`;
	}
	function dailyQuestCountLabel(pending) {
		const count = pending.length;
		if (count === 0) return "Daily Quests";
		const daily = pending.filter((quest) => quest.kind === "daily").length;
		const weekend = pending.filter((quest) => quest.kind === "weekend").length;
		if (daily > 0 && weekend > 0) return count === 2 ? "Daily and Weekend Quests" : `${String(count)} Daily and Weekend Quests`;
		if (weekend > 0) return count === 1 ? "Weekend Quest" : `${String(count)} Weekend Quests`;
		return count === 1 ? "Daily Quest" : `${String(count)} Daily Quests`;
	}
	function dailyQuestsActivityLabel(pending, options) {
		const beforePart = options.beforeSwap ? " before swapping" : "";
		const questsName = dailyQuestCountLabel(pending);
		return options.utcDeadline ? `Complete ${questsName} (${utcResetDeadlineLabel(new Date(options.nowMs))})` : `Complete ${questsName}${beforePart}`;
	}
	function activityLabel(key, bonus, options) {
		const beforePart = options.beforeSwap ? " before swapping" : "";
		switch (key) {
			case "steamQuests": return steamQuestsActivityLabel(bonus, {
				beforeSwap: options.beforeSwap,
				pendingCount: options.steamQuestCount ?? 0
			});
			case "watchTwitch": return twitchActivityLabel(options);
			case "dailyQuests": return dailyQuestsActivityLabel(options.dailyQuestPending ?? [], {
				beforeSwap: options.beforeSwap,
				utcDeadline: options.utcDeadline,
				nowMs: options.nowMs
			});
			case "discordPoll": return discordPollActivityLabel(bonus, options);
			case "timeOnSite": return `Earn Time on Site ARP${(options.phase === "after" || options.phase === "afterNow") && bonus > 0 ? " (equip ToS bonus before 5 ARP)" : ""}${beforePart}`;
			default: return key;
		}
	}
	function msAfterUnlockBeforeReset(waitMs, nowMs) {
		return Math.max(0, msUntilUtcMidnight(new Date(nowMs)) - waitMs);
	}
	function canFinishTwitchAfterUnlock(waitMs, watchRemainingMs, bufferMs, nowMs) {
		return Math.max(0, msUntilUtcMidnight(new Date(nowMs)) - waitMs - bufferMs) >= watchRemainingMs;
	}
	function activityTodoArp(options) {
		const { key, bonusForText, allArpPct, twitchArp, siteState, nowMs } = options;
		if (key === "watchTwitch") return twitchArp;
		if (key === "timeOnSite") return Math.round((BASE_ACTIVITY.timeOnSiteBasePerDay + bonusForText) * (1 + allArpPct));
		if (key === "steamQuests") {
			const bases = remainingSteamQuestRewards(siteState);
			return Math.round((bases.reduce((sum, value) => sum + value, 0) + bonusForText * bases.length) * (1 + allArpPct));
		}
		if (key === "dailyQuests") {
			let base = BASE_ACTIVITY.dailyQuestBase;
			const day = new Date(nowMs).getUTCDay();
			if (day === 0 || day === 6) base += BASE_ACTIVITY.weekendQuestBase;
			return Math.round((base + bonusForText) * (1 + allArpPct));
		}
		if (key === "discordPoll") return Math.round((BASE_ACTIVITY.discordPollBase + bonusForText) * (1 + allArpPct));
		return Math.round(bonusForText * (1 + allArpPct));
	}
	function activityTodoUrgency(options) {
		const { key, phase, waitMs, watchRemainingMs, isUtcDaily, bonusForText, allArpPct, nowMs, siteState } = options;
		const readyAtMs = phase === "after" ? waitMs : 0;
		const twitchArp = key === "watchTwitch" ? Math.round(Math.max(0, watchRemainingMs) / MS_PER_MINUTE * (1 + allArpPct)) : 0;
		return actionUrgency({
			kind: readyAtMs > 0 ? "schedule" : "action",
			readyAtMs,
			durationMs: activityDurationMs(key, watchRemainingMs),
			...isUtcDaily && { deadlineMs: msUntilUtcMidnight(new Date(nowMs)) },
			arp: activityTodoArp({
				key,
				bonusForText,
				allArpPct,
				twitchArp,
				siteState,
				nowMs
			}),
			chain: phaseChain(phase)
		});
	}
	function steamQuestsTodoExtras(siteState, bonus) {
		const pending = remainingSteamQuestRows(siteState);
		const reasons = [];
		if (bonus > 0) reasons.push({ text: "Equip bonus before starting" });
		if (pending.some((quest) => quest.libraryPending === true)) reasons.push({ text: STEAM_LIBRARY_PENDING_HINT });
		return reasons.length === 0 ? { count: pending.length } : {
			count: pending.length,
			reasons
		};
	}
	function dailyQuestsTodoExtras(siteState) {
		return { pending: remainingDailyQuestRows(siteState) };
	}
	function activityTodoReasons(options) {
		const { key, phase, waitMs, watchRemainingMs, allArpPct, upcomingReset, steamQuests, dailyQuests, nowMs } = options;
		const reasons = [];
		if (key === "watchTwitch") {
			const twitchReason = twitchArpReason({
				phase,
				waitMs,
				watchRemainingMs,
				allArpPct,
				...upcomingReset && { upcomingReset },
				nowMs
			});
			if (twitchReason) reasons.push(twitchReason);
		} else if (steamQuests?.reasons) reasons.push(...steamQuests.reasons);
		else if (dailyQuests?.reasons) reasons.push(...dailyQuests.reasons);
		if (upcomingReset === "steam") reasons.push({ text: "after Monday 00:00 UTC reset" });
		else if (upcomingReset === "utc" && key !== "watchTwitch") reasons.push({ text: "after 00:00 UTC reset" });
		return reasons.length > 0 ? reasons : void 0;
	}
	function buildActivityTodo(options) {
		const { key, phase, needsSwap, currentBonus, bestBonus, afterNowBonus, isUtcDaily, waitMs, watchRemainingMs, allArpPct, siteState, utcDailyEndBufferMs: cutoffMs, nowMs, upcomingReset } = options;
		const bonusForText = bonusForActivityPhase(phase, currentBonus, bestBonus, afterNowBonus);
		const steamQuests = key === "steamQuests" ? steamQuestsTodoExtras(siteState, bonusForText) : void 0;
		const dailyQuests = key === "dailyQuests" ? dailyQuestsTodoExtras(siteState) : void 0;
		const todo = {
			text: activityLabel(key, bonusForText, {
				beforeSwap: phase === "before" && needsSwap && currentBonus > 0,
				utcDeadline: isUtcDaily && upcomingReset === void 0,
				phase,
				waitMs,
				watchRemainingMs,
				utcDailyEndBufferMs: cutoffMs,
				nowMs,
				...steamQuests && { steamQuestCount: steamQuests.count },
				...dailyQuests && { dailyQuestPending: dailyQuests.pending }
			}),
			urgency: activityTodoUrgency({
				key,
				phase,
				waitMs,
				watchRemainingMs,
				isUtcDaily: isUtcDaily && upcomingReset === void 0,
				bonusForText,
				allArpPct,
				nowMs,
				siteState
			})
		};
		const reasons = activityTodoReasons({
			key,
			phase,
			waitMs,
			watchRemainingMs,
			allArpPct,
			nowMs,
			...upcomingReset && { upcomingReset },
			...steamQuests && { steamQuests },
			...dailyQuests && { dailyQuests }
		});
		if (reasons) todo.reasons = reasons;
		if (key === "watchTwitch" && upcomingReset === void 0) todo.openTwitchStream = true;
		if (isUtcDaily && upcomingReset === void 0 && msUntilUtcMidnight(new Date(nowMs)) <= 72e5) todo.tone = "warn";
		return todo;
	}
	function pushTodoByPhase(buckets, phase, todo) {
		if (phase === "before") {
			buckets.beforeSwap.push(todo);
			return;
		}
		if (phase === "afterNow") {
			buckets.afterNow.push(todo);
			return;
		}
		if (phase === "after") {
			buckets.afterSwap.push(todo);
			return;
		}
		buckets.other.push(todo);
	}
	function utcResetTodoRank(todo) {
		if (/(Daily|Weekend) quest/i.test(todo.text)) return 0;
		return /Watch Twitch/i.test(todo.text) ? 1 : 2;
	}
	function sortTodosByUtcDeadline(items) {
		return items.toSorted((left, right) => {
			const leftUrgent = /00:00 UTC/i.test(left.text) ? 0 : 1;
			const rightUrgent = /00:00 UTC/i.test(right.text) ? 0 : 1;
			return leftUrgent === rightUrgent ? utcResetTodoRank(left) - utcResetTodoRank(right) : leftUrgent - rightUrgent;
		});
	}
	function upcomingResetAtMs(key, siteState, plannedWear, isTodayDue, nowMs) {
		if (!plannedWear || isTodayDue) return;
		if (key === "steamQuests") {
			if (isActivityPending(siteState.caps, "steamQuests")) return;
			const monday = msUntilNextSteamQuestWeek(nowMs);
			return canCompleteInWearWindow(monday, monday + STEAM_WEEK_MS, plannedWear.waitMs, 0) ? monday : void 0;
		}
		if (!isUtcDailyActivity(key)) return;
		const midnight = msUntilUtcMidnight(new Date(nowMs));
		const duration = key === "watchTwitch" ? twitchFullDayMs(plannedWear.stats, siteState) : activityDurationMs(key, 0);
		return canCompleteInWearWindow(midnight, midnight + 864e5, plannedWear.waitMs, duration) ? midnight : void 0;
	}
	function waitMsForActivityPhase(phase, delayWaitMs, waitMs) {
		if (phase === "afterNow") return 0;
		return phase === "after" ? delayWaitMs : waitMs;
	}
	function resolveUtcDailyPhase(options) {
		const { key, needsSwap, waitMs, current, best, afterNow, hasImmediateEquip, watchRemainingMs, siteState, plannedWear, utcDailyEndBufferMs: cutoffMs, nowMs } = options;
		const currentArp = activityWindowArp(current, key, siteState, nowMs);
		const afterNowArp = activityWindowArp(afterNow ?? current, key, siteState, nowMs);
		if (needsSwap && hasImmediateEquip && afterNowArp >= currentArp) return "afterNow";
		const futureWaitMs = plannedWear?.waitMs ?? waitMs;
		const futureArp = activityWindowArp(plannedWear?.stats ?? best, key, siteState, nowMs);
		const durationMs = activityDurationMs(key, watchRemainingMs);
		return (key === "watchTwitch" ? canFinishTwitchAfterUnlock(futureWaitMs, watchRemainingMs, cutoffMs, nowMs) : canCompleteInWearWindow(0, msUntilUtcMidnight(new Date(nowMs)), futureWaitMs, durationMs)) && futureArp > currentArp ? "after" : "before";
	}
	function resolveActivityPhase(options) {
		const { key, needsSwap, expiresBeforeUnlock, currentBonus, bestBonus, afterNowBonus, waitMs, canEquipBeforeReset, isUtcDaily, current, best, afterNow, hasImmediateEquip, watchRemainingMs, siteState, plannedWear, utcDailyEndBufferMs: cutoffMs, nowMs } = options;
		if (isUtcDaily) return resolveUtcDailyPhase({
			key,
			needsSwap,
			waitMs,
			current,
			best,
			afterNow,
			hasImmediateEquip,
			watchRemainingMs,
			siteState,
			plannedWear,
			utcDailyEndBufferMs: cutoffMs,
			nowMs
		});
		if (key === "steamQuests" && plannedWear && activityWindowArp(plannedWear.stats, key, siteState, nowMs) > activityWindowArp(current, key, siteState, nowMs) && canCompleteInWearWindow(0, msUntilNextSteamQuestWeek(nowMs), plannedWear.waitMs, 0)) return "after";
		if (!needsSwap) return "other";
		if (hasImmediateEquip && afterNowBonus >= currentBonus) return "afterNow";
		if (expiresBeforeUnlock || currentBonus > bestBonus) return "before";
		if (bestBonus > currentBonus && (waitMs === 0 || canEquipBeforeReset)) return "after";
		if (currentBonus > 0 && currentBonus >= bestBonus) return "before";
		if (bestBonus <= 0) return "other";
		return !canEquipBeforeReset && waitMs > 0 ? "other" : "after";
	}
	function allArpPctForPhase(phase, current, best, afterNow, plannedWear) {
		if (phase === "after") return plannedWear?.stats.allArpPct ?? best?.allArpPct ?? 0;
		return phase === "afterNow" ? afterNow?.allArpPct ?? current?.allArpPct ?? 0 : current?.allArpPct ?? 0;
	}
	function appendDueActivityTodo(options) {
		const { buckets, rule, needsSwap, current, best, afterNow, hasImmediateEquip, watchAfterMs, siteState, plannedWear, currentBonus, bestBonus, afterNowBonus, isUtcDaily, delayWaitMs, waitMs, isExpiresBeforeUnlock, utcDailyEndBufferMs: cutoffMs, nowMs } = options;
		const phase = resolveActivityPhase({
			key: rule.key,
			needsSwap,
			expiresBeforeUnlock: isExpiresBeforeUnlock,
			currentBonus,
			bestBonus,
			afterNowBonus,
			waitMs: delayWaitMs,
			canEquipBeforeReset: delayWaitMs <= msUntilUtcMidnight(new Date(nowMs)),
			isUtcDaily,
			current,
			best,
			afterNow,
			hasImmediateEquip,
			watchRemainingMs: watchAfterMs,
			siteState,
			plannedWear,
			utcDailyEndBufferMs: cutoffMs,
			nowMs
		});
		const watchRemainingMs = rule.key === "watchTwitch" ? twitchWatchRemainingMs(siteState, bonusForActivityPhase(phase, currentBonus, bestBonus, afterNowBonus)) : watchAfterMs;
		pushTodoByPhase(buckets, phase, buildActivityTodo({
			key: rule.key,
			phase,
			needsSwap,
			currentBonus,
			bestBonus,
			afterNowBonus,
			isUtcDaily,
			waitMs: waitMsForActivityPhase(phase, delayWaitMs, waitMs),
			watchRemainingMs,
			allArpPct: allArpPctForPhase(phase, current, best, afterNow, plannedWear),
			siteState,
			utcDailyEndBufferMs: cutoffMs,
			nowMs
		}));
	}
	function appendUpcomingActivityTodo(options) {
		const { buckets, rule, needsSwap, plannedWear, upcomingAt, currentBonus, bestBonus, afterNowBonus, isUtcDaily, watchAfterMs, siteState, utcDailyEndBufferMs: cutoffMs, nowMs } = options;
		const upcomingWatchMs = rule.key === "watchTwitch" ? twitchFullDayMs(plannedWear.stats, siteState) : watchAfterMs;
		pushTodoByPhase(buckets, "after", buildActivityTodo({
			key: rule.key,
			phase: "after",
			needsSwap,
			currentBonus,
			bestBonus,
			afterNowBonus,
			isUtcDaily,
			waitMs: Math.max(upcomingAt, plannedWear.waitMs),
			watchRemainingMs: upcomingWatchMs,
			allArpPct: plannedWear.stats.allArpPct,
			siteState,
			utcDailyEndBufferMs: cutoffMs,
			nowMs,
			upcomingReset: rule.key === "steamQuests" ? "steam" : "utc"
		}));
	}
	function isSequencedActivityDue(rule, settings, siteState, watchRemainingMs) {
		if (!isActivityEnabled$1(settings, rule.key)) return false;
		return rule.key === "watchTwitch" ? watchRemainingMs > 0 && isActivityAvailable(siteState.caps, "watchTwitch") : rule.isDue(siteState.caps);
	}
	function communityEventTodoUrgency(event, pending, etaMs, playPlan, allArpWaitMs) {
		const needPlayMs = playPlan.needPlayMs > 0 ? playPlan.needPlayMs : communityEventPersonalNeedMs(event);
		if (needPlayMs > 0 || pending.waitingPersonalArp > 0 || pending.waitingPersonalNonArpLabels.length > 0) {
			const arp = Math.max(pending.waitingPersonalArp, pending.waitingCommunityArp);
			const isHoldForAllArp = playPlan.shouldHoldPlayForAllArp;
			const readyAtMs = isHoldForAllArp ? allArpWaitMs : 0;
			return actionUrgency({
				kind: readyAtMs > 0 ? "schedule" : "action",
				readyAtMs,
				durationMs: needPlayMs,
				...arp > 0 && { arp },
				chain: isHoldForAllArp ? "after" : "before"
			});
		}
		const waitingArp = pending.waitingCommunityArp + pending.imminentArp + pending.waitingPersonalArp;
		if (etaMs === void 0) return actionUrgency({
			kind: "info",
			readyAtMs: 0,
			durationMs: 0,
			arp: waitingArp
		});
		return actionUrgency({
			kind: "schedule",
			readyAtMs: etaMs,
			durationMs: 0,
			deadlineMs: etaMs,
			arp: waitingArp
		});
	}
	function pushCommunityEventTodo(todos, siteState, settings, options = {}) {
		const event = siteState.communityEvent;
		if (!isActivityEnabled$1(settings, "steamCommunityEvent") || !event?.isLive || !canEarnCommunityEventArp(event)) return;
		const pending = breakDownCommunityEventPending(event);
		if (pending.pendingCount <= 0 && pending.pendingNonArpCount <= 0 && nextLockedCommunityArpMilestone(event) === void 0) return;
		const nowMs = options.nowMs ?? Date.now();
		const allArpPct = options.allArpPct ?? 0;
		const playPlan = resolveCommunityEventPlayPlan(event, {
			allArpWaitMs: options.allArpWaitMs ?? 0,
			hasAllArpInventory: options.hasAllArpInventory === true,
			hasAllArpEquipped: options.hasAllArpEquipped === true,
			nowMs
		});
		const { text, later } = describeCommunityEventPendingParts(event, allArpPct);
		const reasons = [];
		if (later) reasons.push({ text: later });
		if (event.libraryPending) reasons.push({ text: STEAM_LIBRARY_PENDING_HINT });
		const todo = {
			text: `Community Event: ${text}`,
			urgency: communityEventTodoUrgency(event, pending, estimateNextCommunityUnlock(event, nowMs)?.etaMs, playPlan, options.allArpWaitMs ?? 0)
		};
		if (reasons.length > 0) todo.reasons = reasons;
		todos.push(todo);
	}
	function buildSequencedActivityTodos(result, settings, siteState, options) {
		const buckets = {
			beforeSwap: [],
			afterNow: [],
			afterSwap: [],
			other: []
		};
		const { needsSwap, waitMs: fallbackWaitMs, nowMs } = options;
		const current = result.current;
		const best = result.best;
		const plan = best ? planLoadoutChanges(best.artifacts, current, settings, result.slotLocks, nowMs) : void 0;
		const waitMs = plan?.waitMs ?? fallbackWaitMs;
		const cutoffMs = utcDailyEndBufferMs(settings);
		const plannedWear = plannedWearForResets(result, waitMs);
		const hasImmediateEquip = (plan?.now.length ?? 0) > 0;
		const afterNow = best && plan ? activityStatsForArtifacts(artifactsAfterImmediateEquip(current, best, plan)) : void 0;
		const watchAfterMs = twitchWatchRemainingMs(siteState, Math.max(comboBonusForActivity(current, "watchTwitch"), comboBonusForActivity(afterNow ?? current, "watchTwitch"), comboBonusForActivity(best, "watchTwitch"), comboBonusForActivity(plannedWear?.stats, "watchTwitch")));
		for (const rule of ACTIVITY_TODO_RULES) {
			if (!isActivityEnabled$1(settings, rule.key)) continue;
			const isTodayDue = isSequencedActivityDue(rule, settings, siteState, watchAfterMs);
			const upcomingAt = upcomingResetAtMs(rule.key, siteState, plannedWear, isTodayDue, nowMs);
			if (!isTodayDue && upcomingAt === void 0) continue;
			const currentBonus = comboBonusForActivity(current, rule.key);
			const bestBonus = comboBonusForActivity(plannedWear?.stats ?? best, rule.key);
			const afterNowBonus = comboBonusForActivity(afterNow ?? current, rule.key);
			const isUtcDaily = isUtcDailyActivity(rule.key);
			const delayWaitMs = plannedWear?.waitMs ?? waitMs;
			const isExpiresBeforeUnlock = isUtcDaily && delayWaitMs > msUntilUtcMidnight(new Date(nowMs)) && delayWaitMs > 0;
			if (isTodayDue) appendDueActivityTodo({
				buckets,
				rule,
				needsSwap,
				current,
				best,
				afterNow,
				hasImmediateEquip,
				watchAfterMs,
				siteState,
				plannedWear,
				currentBonus,
				bestBonus,
				afterNowBonus,
				isUtcDaily,
				delayWaitMs,
				waitMs,
				isExpiresBeforeUnlock,
				utcDailyEndBufferMs: cutoffMs,
				nowMs
			});
			if (upcomingAt !== void 0 && plannedWear) appendUpcomingActivityTodo({
				buckets,
				rule,
				needsSwap,
				plannedWear,
				upcomingAt,
				currentBonus,
				bestBonus,
				afterNowBonus,
				isUtcDaily,
				watchAfterMs,
				siteState,
				utcDailyEndBufferMs: cutoffMs,
				nowMs
			});
		}
		pushCommunityEventTodo(buckets.other, siteState, settings, {
			allArpPct: current?.allArpPct ?? 0,
			nowMs,
			allArpWaitMs: waitMs,
			hasAllArpInventory: result.hasAllArpOwned === true,
			hasAllArpEquipped: result.hasAllArpEquipped === true
		});
		return {
			beforeSwap: sortTodosByUtcDeadline(buckets.beforeSwap),
			afterNow: sortTodosByUtcDeadline(buckets.afterNow),
			afterSwap: sortTodosByUtcDeadline(buckets.afterSwap),
			other: sortTodosByUtcDeadline(buckets.other)
		};
	}
	function flatBonusReason(amount, label, waitMs, nowMs) {
		return waitMs > msUntilUtcMidnight(new Date(nowMs)) ? `+${String(amount)} ${label} after unlock` : `+${String(amount)} ${label}`;
	}
	function pushAllArpEquipReasons(reasons, allArpPct, siteState) {
		if (allArpPct <= 0) return;
		const event = siteState.communityEvent;
		if (!event?.isLive || !canEarnCommunityEventArp(event)) return;
		const pending = breakDownCommunityEventPending(event);
		if (pending.waitingPersonalArp > 0) reasons.push({ text: `All-ARP% before personal Community Event hours (${formatCommunityEventArp(pending.waitingPersonalArp, allArpPct)})` });
		else if (pending.waitingCommunityArp > 0) reasons.push({ text: `All-ARP% before community unlock (${describeWaitingCommunityArpLine(event, pending.waitingCommunityArp, allArpPct)})` });
	}
	function pushFlatEquipReason(reasons, amount, waitMs, isDueNow, isDueAfterReset, nowLabel, laterLabel, nowMs) {
		if (amount <= 0 || !isDueNow && !isDueAfterReset) return;
		reasons.push({ text: flatBonusReason(amount, isDueNow ? nowLabel : laterLabel, waitMs, nowMs) });
	}
	function collectEquipReasons(siteState, waitMs, stepArtifacts, options = {}) {
		const reasons = [];
		const caps = siteState.caps;
		const stats = activityStatsForArtifacts(stepArtifacts);
		const isPreloadNextUtcDay = options.isPreloadNextUtcDay === true;
		const nowMs = options.nowMs ?? Date.now();
		pushAllArpEquipReasons(reasons, stats.allArpPct, siteState);
		if (stats.marketDiscountPct >= .1) reasons.push({ text: `${String(Math.round(stats.marketDiscountPct * 100))}% Game Vault / marketplace discount before buying` });
		if (isPreloadNextUtcDay) reasons.push({ text: "Start 24h lock before 00:00 UTC reset" });
		const isNextUtcResetInLock = isResetInWearWindow(msUntilUtcMidnight(new Date(nowMs)), waitMs);
		const isSteamDueNow = isActivityPending(caps, "steamQuests");
		pushFlatEquipReason(reasons, stats.steamQuestsFlat, waitMs, isSteamDueNow, isPreloadNextUtcDay || isResetInWearWindow(msUntilNextSteamQuestWeek(nowMs), waitMs), "Steam Quests", "Steam Quests after Monday reset", nowMs);
		pushFlatEquipReason(reasons, stats.watchTwitchFlat, waitMs, isActivityAvailable(caps, "watchTwitch"), isNextUtcResetInLock, "Watch Twitch cap", "Watch Twitch cap after 00:00 UTC", nowMs);
		if (stats.discordPollFlat > 0 && isActivityPending(caps, "discordPoll")) reasons.push({ text: flatBonusReason(stats.discordPollFlat, "Discord Poll", waitMs, nowMs) });
		if (stats.dailyCalendarFlat > 0) reasons.push({ text: flatBonusReason(stats.dailyCalendarFlat, "Tomorrow's Daily Calendar ", waitMs, nowMs) });
		if (options.settings && hasElapsedShowroomLock(options.settings, options.slotLocks, nowMs)) reasons.push({ text: STUCK_SLOT_LOCK_HINT });
		return reasons;
	}
	function comboArtifactsByIds(combo, ids) {
		return combo.artifacts.filter((artifact) => ids.has(artifact.instanceId));
	}
	function buildEquipTodo(options) {
		const { headline, loadout, reasons, tone, urgency = {
			kind: "action",
			readyAtMs: 0,
			durationMs: 0,
			chain: "equip"
		}, equipCombo } = options;
		const resolvedUrgency = urgency;
		const todo = {
			text: headline,
			loadout,
			urgency: resolvedUrgency
		};
		if (reasons.length > 0) todo.reasons = reasons;
		if (tone) todo.tone = tone;
		if (equipCombo && resolvedUrgency.kind === "action" && resolvedUrgency.readyAtMs <= 0 && resolvedUrgency.chain === "equip") todo.equipCombo = equipCombo;
		return todo;
	}
	function deferredSteamTodo(deferred, siteState, nowMs) {
		const { waitMs, artifacts } = deferred;
		return buildEquipTodo({
			headline: deferredSteamSetHeadline(waitMs),
			loadout: loadoutLabel(artifactsForDisplay(deferred)),
			reasons: collectEquipReasons(siteState, waitMs, artifacts, { nowMs }),
			urgency: actionUrgency({
				kind: waitMs > 0 ? "schedule" : "action",
				readyAtMs: waitMs,
				durationMs: 0,
				deadlineMs: msUntilNextSteamQuestWeek(nowMs)
			})
		});
	}
	function deferredSteamSetHeadline(waitMs) {
		if (waitMs <= 0) return "Equip Steam Quests set now";
		if (waitMs > 864e5) return "Equip Steam Quests set after this 24h wear";
		return waitMs >= 864e5 ? "Equip Steam Quests set in 24h" : `Equip Steam Quests set in ${formatMs(waitMs)}`;
	}
	function deferredFlatsTodo(deferred, siteState, nowMs) {
		const { waitMs, artifacts } = deferred;
		const deadlineMs = msUntilUtcMidnight(new Date(nowMs));
		return buildEquipTodo({
			headline: deferredFlatsSetHeadline(waitMs),
			loadout: loadoutLabel(artifactsForDisplay(deferred)),
			reasons: collectEquipReasons(siteState, waitMs, artifacts, { nowMs }),
			urgency: actionUrgency({
				kind: waitMs > 0 ? "schedule" : "action",
				readyAtMs: waitMs,
				durationMs: 0,
				deadlineMs,
				chain: "equip"
			})
		});
	}
	function deferredFlatsSetHeadline(waitMs) {
		if (waitMs <= 0) return "Then equip flats for Twitch / dailies";
		if (waitMs > 864e5) return "Then equip flats after this 24h wear";
		return `Then equip flats in ${formatMs(waitMs)}`;
	}
	function shouldFoldDeferredSteam(best, deferred, isNeedsSwap) {
		return isNeedsSwap && deferred !== void 0 && (best?.steamQuestsFlat ?? 0) > 0;
	}
	function artifactsNotInOther(from, other) {
		const familyIds = new Set(other.map((artifact) => artifact.familyId));
		return from.filter((artifact) => !familyIds.has(artifact.familyId));
	}
	function deferredSteamFollowUpReason(deferred, best) {
		const bonus = activityStatsForArtifacts(deferred.artifacts).steamQuestsFlat;
		const incoming = artifactsNotInOther(deferred.artifacts, best.artifacts);
		return { text: `Then ${loadoutLabel(incoming.length > 0 ? incoming : artifactsForDisplay(deferred))} for +${String(bonus)} Steam` };
	}
	function appendFoldedDeferredSteamReason(laterReasons, best, deferred) {
		if (!deferred || !shouldFoldDeferredSteam(best, deferred, true)) return;
		laterReasons.push(deferredSteamFollowUpReason(deferred, best));
	}
	function upgradeTodosFor(upgrades, instanceIds) {
		const todos = [];
		const seenAffordable = new Set();
		for (const upgrade of upgrades) {
			if (!upgrade.isAffordable) break;
			const instanceId = upgrade.artifact.instanceId;
			if (!instanceIds.has(instanceId)) continue;
			const todo = {
				text: `Upgrade ${upgrade.artifact.displayName} to ${TIER_LABELS[upgrade.toTier]} (${String(upgrade.fragmentCost)} frag)`,
				urgency: {
					kind: "action",
					readyAtMs: 0,
					durationMs: 0,
					chain: "equip"
				}
			};
			if (!seenAffordable.has(instanceId)) {
				seenAffordable.add(instanceId);
				todo.upgradeInstanceId = instanceId;
			}
			todos.push(todo);
		}
		return todos;
	}
	function nowEquipLoadout(plan) {
		return plan.now.map((change) => plannedEquipLabel(change)).join(" + ");
	}
	function buildPartialEquipTodos(plan, laterReasons) {
		if (plan.now.length === 0) return;
		const nowTodo = buildEquipTodo({
			headline: "Equip now",
			loadout: nowEquipLoadout(plan),
			reasons: [],
			equipCombo: "best"
		});
		if (plan.laterNames.length > 0) return [nowTodo, buildEquipTodo({
			headline: `Equip in ${formatMs(plan.waitMs)}`,
			loadout: plan.laterNames.join(" + "),
			reasons: laterReasons,
			urgency: {
				kind: "schedule",
				readyAtMs: plan.waitMs,
				durationMs: 0,
				chain: "equip"
			}
		})];
		return plan.lockedSlots.length > 0 ? [nowTodo] : void 0;
	}
	function lockedSlotEquipTodos(options) {
		const { laterLabel, laterReasons, laterUpgrades, nowUpgrades, swapWaitMs, beforeSwapCount } = options;
		if (swapWaitMs <= 0) return {
			immediate: [...nowUpgrades, buildEquipTodo({
				headline: beforeSwapCount > 0 ? "Then equip" : "Equip now",
				loadout: laterLabel,
				reasons: laterReasons,
				urgency: {
					kind: "action",
					readyAtMs: 0,
					durationMs: 0,
					chain: "equip"
				},
				equipCombo: "best"
			})],
			later: laterUpgrades
		};
		return {
			immediate: nowUpgrades,
			later: [...laterUpgrades, buildEquipTodo({
				headline: `Equip in ${formatMs(swapWaitMs)}`,
				loadout: laterLabel,
				reasons: laterReasons,
				urgency: {
					kind: "schedule",
					readyAtMs: swapWaitMs,
					durationMs: 0,
					chain: "equip"
				}
			})]
		};
	}
	function buildSwapEquipTodos(options) {
		const { best, current, settings, siteState, slotLocks, isLocked, waitMs, beforeSwapCount, upgrades, isPreloadNextUtcDay = false, deferredSteam, nowMs } = options;
		const plan = planLoadoutChanges(best.artifacts, current, settings, slotLocks, nowMs);
		const swapWaitMs = plan.waitMs > 0 ? plan.waitMs : waitMs;
		const laterArtifacts = comboArtifactsByIds(best, new Set(plan.later.map((change) => change.artifactId)));
		const laterReasons = collectEquipReasons(siteState, swapWaitMs, laterArtifacts.length > 0 ? laterArtifacts : best.artifacts, {
			isPreloadNextUtcDay,
			settings,
			slotLocks,
			nowMs
		});
		appendFoldedDeferredSteamReason(laterReasons, best, deferredSteam);
		const label = comboLabel(best);
		const nowUpgrades = upgradeTodosFor(upgrades, new Set(plan.now.map((change) => change.artifactId)));
		const laterUpgrades = upgradeTodosFor(upgrades, new Set(plan.later.map((change) => change.artifactId)));
		const partial = buildPartialEquipTodos(plan, laterReasons);
		if (partial && partial.length >= 2) {
			const [nowTodo, ...rest] = partial;
			return {
				immediate: nowTodo ? [...nowUpgrades, nowTodo] : nowUpgrades,
				later: [...laterUpgrades, ...rest]
			};
		}
		if (partial) return {
			immediate: [...nowUpgrades, ...partial],
			later: laterUpgrades
		};
		if (isLocked) return lockedSlotEquipTodos({
			laterLabel: plan.laterNames.length > 0 ? plan.laterNames.join(" + ") : label,
			laterReasons,
			laterUpgrades,
			nowUpgrades,
			swapWaitMs,
			beforeSwapCount
		});
		return {
			immediate: [...nowUpgrades, buildEquipTodo({
				headline: beforeSwapCount > 0 ? "Then equip" : "Equip now",
				loadout: nowEquipLoadout(plan) || label,
				reasons: laterReasons,
				urgency: {
					kind: "action",
					readyAtMs: 0,
					durationMs: 0,
					chain: "equip"
				},
				equipCombo: "best"
			})],
			later: laterUpgrades
		};
	}
	function pushLockedCommunityAllArpTodos(todos, options) {
		const { siteState, isLocked, waitMs, hasOwnedAllArp, hasAllArpEquipped, nowMs = Date.now() } = options;
		if (!hasOwnedAllArp || hasAllArpEquipped || !isLocked) return;
		const event = siteState.communityEvent;
		if (!event || !canEarnCommunityEventArp(event)) return;
		const pending = breakDownCommunityEventPending(event);
		const playPlan = resolveCommunityEventPlayPlan(event, {
			allArpWaitMs: waitMs,
			hasAllArpInventory: hasOwnedAllArp,
			hasAllArpEquipped,
			nowMs
		});
		if (playPlan.shouldHoldPlayForAllArp && (pending.waitingPersonalArp > 0 || playPlan.needPlayMs > 0)) {
			todos.push({
				tone: "warn",
				text: `Slots on cooldown (${formatMs(waitMs)} left)`,
				reasons: [{ text: pending.waitingPersonalArp > 0 ? `Equip All-ARP% before playing Community Event hours (${formatCommunityEventArp(pending.waitingPersonalArp)} community-unlocked)` : `Equip All-ARP% before playing Community Event hours (next community unlock)` }],
				urgency: {
					kind: "schedule",
					readyAtMs: waitMs,
					durationMs: 0,
					arp: pending.waitingPersonalArp,
					chain: "equip"
				}
			});
			return;
		}
		if (pending.waitingCommunityArp > 0) todos.push({
			tone: "muted",
			text: `Slots on cooldown (${formatMs(waitMs)} left)`,
			reasons: [{ text: `Consider All-ARP% before community unlock (${describeWaitingCommunityArpLine(event, pending.waitingCommunityArp)})` }],
			urgency: {
				kind: "info",
				readyAtMs: waitMs,
				durationMs: 0,
				arp: pending.waitingCommunityArp
			}
		});
	}
	function pushEquipPlanTodos(todos, options) {
		const { best, isMatchingLoadout, upgrades } = options;
		if (!best || !isMatchingLoadout) return;
		const equippedIds = new Set(best.artifacts.map((artifact) => artifact.instanceId));
		todos.push(...upgradeTodosFor(upgrades, equippedIds));
	}
	function battlePassClaimCountLabel(readyAll, readyArp) {
		if (readyArp <= 0) return readyAll === 1 ? "1 Battle Pass reward" : `${String(readyAll)} Battle Pass rewards`;
		if (readyAll === readyArp) return readyArp === 1 ? "1 Battle Pass ARP Boost" : `${String(readyArp)} Battle Pass ARP Boosts`;
		const boosts = readyArp === 1 ? "1 ARP Boost" : `${String(readyArp)} ARP Boosts`;
		return `${String(readyAll)} Battle Pass rewards (${boosts})`;
	}
	function holdArpBoostReason(readyArp, lockedArp = 0) {
		return `Does not claim ${readyArp === 1 ? "1 ARP Boost" : `${String(readyArp)} ARP Boosts`} — those wait for All-ARP%${lockedArp > 0 ? ` · ${String(lockedArp)} still locked on track` : ""}`;
	}
	function battlePassArpHoldCautionText(readyArp, lockedArp) {
		const readyLabel = readyArp === 1 ? "1 ready" : `${String(readyArp)} ready`;
		if (lockedArp > 0) return `Don't claim Battle Pass ARP Boost yet (${readyLabel} · ${String(lockedArp)} locked)`;
		return `Don't claim Battle Pass ARP Boost yet (${readyLabel})`;
	}
	function battlePassArpHoldCautionReason(hasScheduledAllArp) {
		return hasScheduledAllArp ? "Claim after All-ARP% is on" : "All-ARP% lock not worth it vs current set — claim when All-ARP% is already on";
	}
	function nonArpBattlePassClaimLabel(nonArp) {
		return nonArp === 1 ? "1 cosmetic / fragment" : `${String(nonArp)} cosmetics / fragments`;
	}
	function pushHeldArpBattlePassTodos(todos, siteState, readyArp, hasScheduledAllArp, allArpReadyAtMs = 0) {
		const lockedArp = battlePassLockedArpBoosts(siteState.battlePass);
		const nonArp = battlePassReadyNonArp(siteState.battlePass);
		if (nonArp > 0) {
			const reasons = [{ text: holdArpBoostReason(readyArp, lockedArp) }];
			if (!hasScheduledAllArp) reasons.push({ text: lockedArp > 0 ? "Claim ARP Boosts when All-ARP% is already on (lock not worth dedicating)" : "More boosts may unlock — claim those when All-ARP% is already on" });
			todos.push({
				text: `Claim ${nonArpBattlePassClaimLabel(nonArp)} now (not ARP Boosts)`,
				reasons,
				claimBattlePass: true,
				claimBattlePassSkipArp: true,
				urgency: {
					kind: "action",
					readyAtMs: 0,
					durationMs: 0,
					chain: "before"
				}
			});
		}
		if (hasScheduledAllArp) todos.push({
			text: `Claim ${battlePassClaimCountLabel(readyArp, readyArp)}`,
			urgency: {
				kind: "schedule",
				readyAtMs: allArpReadyAtMs,
				durationMs: 0,
				arp: readyArp,
				chain: "after"
			}
		});
	}
	function pushStartBattlePassTodo(todos, siteState) {
		const battlePass = siteState.battlePass;
		if (battlePass?.needsStart !== true) return;
		const todo = {
			tone: "warn",
			text: "Start Battle Pass — new season (ARP only counts after Start)",
			reasons: [{ text: "Select Start Battle Pass on the track before farming ARP this season" }],
			startBattlePass: true,
			urgency: {
				kind: "action",
				readyAtMs: 0,
				durationMs: 0,
				chain: "before"
			}
		};
		if (battlePass.url) {
			todo.openHref = battlePass.url;
			todo.openHrefLabel = "Open Battle Pass";
		}
		todos.push(todo);
	}
	function pushBattlePassTodo(todos, siteState, options) {
		if (siteState.battlePass?.needsStart === true) return;
		const readyAll = siteState.battlePass?.readyToClaim ?? 0;
		if (readyAll <= 0) return;
		const readyArp = battlePassClaimableArp(siteState.battlePass);
		const { ownsAllArp, hasAllArpEquipped, afterAllArpEquipped = false, seasonEndsBeforeAllArp = false, allArpReadyAtMs = 0, nowMs = Date.now() } = options;
		const shouldWaitForAllArpSwap = ownsAllArp && !hasAllArpEquipped && !seasonEndsBeforeAllArp;
		const shouldShowClaimAll = shouldShowBattlePassClaimAll(siteState.battlePass, shouldWaitForAllArpSwap);
		const countLabel = battlePassClaimCountLabel(readyAll, readyArp);
		if (readyArp <= 0) {
			const nonArp = battlePassReadyNonArp(siteState.battlePass);
			todos.push({
				text: nonArp > 0 ? `Claim ${nonArpBattlePassClaimLabel(nonArp)}` : `Claim ${countLabel}`,
				claimBattlePass: shouldShowClaimAll,
				claimBattlePassSkipArp: true,
				urgency: {
					kind: "action",
					readyAtMs: 0,
					durationMs: 0,
					chain: "before"
				}
			});
			return;
		}
		if (hasAllArpEquipped) {
			todos.push({
				text: `Claim ${countLabel} now — All-ARP% is equipped`,
				claimBattlePass: shouldShowClaimAll,
				urgency: {
					kind: "action",
					readyAtMs: 0,
					durationMs: 0,
					arp: readyArp,
					chain: "before"
				}
			});
			return;
		}
		if (ownsAllArp && seasonEndsBeforeAllArp) {
			const left = battlePassRemainingMs(siteState.battlePass, nowMs);
			const todo = {
				tone: "warn",
				text: `Claim ${countLabel} now — Battle Pass ends before All-ARP% can be equipped`,
				claimBattlePass: shouldShowClaimAll,
				urgency: actionUrgency({
					kind: "action",
					readyAtMs: 0,
					durationMs: 0,
					...typeof left === "number" && { deadlineMs: left },
					arp: readyArp,
					chain: "before"
				})
			};
			if (left !== void 0) todo.reasons = [{ text: `Ends in ${formatMs(left)}` }];
			todos.push(todo);
			return;
		}
		if (ownsAllArp) {
			pushHeldArpBattlePassTodos(todos, siteState, readyArp, afterAllArpEquipped, allArpReadyAtMs);
			return;
		}
		todos.push({
			text: `Claim ${countLabel}`,
			claimBattlePass: shouldShowClaimAll,
			urgency: {
				kind: "action",
				readyAtMs: 0,
				durationMs: 0,
				arp: readyArp,
				chain: "before"
			}
		});
	}
	function allArpArtifactsFromResult(result) {
		const loadout = result.allArpLoadout;
		if (loadout && loadout.artifacts.length > 0 && loadout.allArpPct > 0) return loadout.artifacts;
		const deferred = result.deferredAllArp?.artifacts;
		return deferred && deferred.length > 0 ? deferred : void 0;
	}
	function battlePassAllArpEquipWaitMs(options) {
		const { result, plan, isNeedsSwap, settings, allArpArtifacts, nowMs } = options;
		const best = result.best;
		if (isNeedsSwap && best !== void 0 && best.allArpPct <= 0 && !isSameLoadout(best.artifacts, allArpArtifacts)) return (plan?.waitMs ?? 0) + COOLDOWN_MS;
		const wearing = result.current?.artifacts;
		const targetIds = new Set(allArpArtifacts.map((artifact) => artifact.instanceId));
		let waitMs = 0;
		for (const position of [
			1,
			2,
			3
		]) {
			const equipped = wearing?.find((artifact) => artifact.equippedPosition === position);
			if (equipped && targetIds.has(equipped.instanceId)) continue;
			waitMs = Math.max(waitMs, showroomCooldownRemainingMs(settings, position, {
				now: nowMs,
				...result.slotLocks && { slotLocks: result.slotLocks },
				...typeof equipped?.slotLocked === "boolean" && { equippedSlotLocked: equipped.slotLocked }
			}));
		}
		return waitMs;
	}
	function battlePassAllArpEquipTodo(options) {
		const artifacts = allArpArtifactsFromResult(options.result);
		const waitMs = battlePassAllArpEquipWaitMs({
			result: options.result,
			plan: options.plan,
			isNeedsSwap: options.isNeedsSwap,
			settings: options.settings,
			allArpArtifacts: artifacts ?? [],
			nowMs: options.nowMs
		});
		const arpReady = battlePassClaimableArp(options.siteState.battlePass);
		return buildEquipTodo({
			headline: waitMs > 0 ? `Equip All-ARP% in ${formatMs(waitMs)}` : "Equip All-ARP%",
			loadout: artifacts ? loadoutLabel(artifactsForDisplay(options.result.allArpLoadout ?? options.result.deferredAllArp ?? { artifacts })) : "All-ARP% set",
			reasons: [],
			urgency: actionUrgency({
				kind: waitMs > 0 ? "schedule" : "action",
				readyAtMs: waitMs,
				durationMs: 0,
				...arpReady > 0 && { arp: arpReady },
				chain: "equip"
			}),
			equipCombo: "allArp"
		});
	}
	function battlePassAllArpSchedule(options) {
		const deferred = options.result.deferredAllArp;
		const artifacts = allArpArtifactsFromResult(options.result);
		const shouldAddEquipTodo = options.shouldDeferBattlePassClaim && options.result.worthDedicatedAllArpForBattlePass === true && !options.hasPlannedAllArp && deferred === void 0 && (artifacts !== void 0 || options.result.hasAllArpOwned === true);
		const hasCePersonalAllArpHold = options.hasCePersonalAllArpHold === true;
		const hasScheduledAllArp = options.hasPlannedAllArp || deferred !== void 0 || shouldAddEquipTodo || hasCePersonalAllArpHold;
		if (options.hasPlannedAllArp) return {
			hasScheduledAllArp,
			readyAtMs: options.waitMs,
			shouldAddEquipTodo
		};
		if (deferred) return {
			hasScheduledAllArp,
			readyAtMs: deferred.waitMs,
			shouldAddEquipTodo
		};
		if (shouldAddEquipTodo && artifacts) return {
			hasScheduledAllArp,
			readyAtMs: battlePassAllArpEquipWaitMs({
				result: options.result,
				plan: options.plan,
				isNeedsSwap: options.isNeedsSwap,
				settings: options.settings,
				allArpArtifacts: artifacts,
				nowMs: options.nowMs
			}),
			shouldAddEquipTodo
		};
		if (shouldAddEquipTodo) return {
			hasScheduledAllArp,
			readyAtMs: (options.plan?.waitMs ?? 0) + (options.isNeedsSwap ? COOLDOWN_MS : 0),
			shouldAddEquipTodo
		};
		if (hasCePersonalAllArpHold) return {
			hasScheduledAllArp,
			readyAtMs: options.waitMs,
			shouldAddEquipTodo
		};
		return {
			hasScheduledAllArp,
			readyAtMs: 0,
			shouldAddEquipTodo
		};
	}
	function pushCommunityAllArpGuards(todos, siteState, isLocked, hasDeferredAllArp, allArpLoadout) {
		const event = siteState.communityEvent;
		if (isLocked || !event || !canEarnCommunityEventArp(event)) return;
		const pending = breakDownCommunityEventPending(event);
		if (pending.waitingPersonalArp > 0) {
			const todo = {
				tone: "warn",
				text: `Equip All-ARP% before playing more Community Event hours (${formatCommunityEventArp(pending.waitingPersonalArp)} community-unlocked)`,
				urgency: {
					kind: "action",
					readyAtMs: 0,
					durationMs: 0,
					arp: pending.waitingPersonalArp,
					chain: "equip"
				}
			};
			if (allArpLoadout && allArpLoadout.allArpPct > 0) {
				todo.loadout = loadoutLabel(artifactsForDisplay(allArpLoadout));
				todo.equipCombo = "allArp";
			}
			todos.push(todo);
			return;
		}
		if (hasDeferredAllArp || pending.waitingCommunityArp <= 0) return;
		todos.push({
			tone: "muted",
			text: `Consider All-ARP% before community unlock (${describeWaitingCommunityArpLine(event, pending.waitingCommunityArp)})`,
			urgency: {
				kind: "info",
				readyAtMs: 0,
				durationMs: 0,
				arp: pending.waitingCommunityArp
			}
		});
	}
	function pushAllArpGuardTodos(todos, siteState, options) {
		const { ownsAllArp, hasAllArpEquipped, isLocked, deferBattlePassClaims } = options;
		if (!ownsAllArp || hasAllArpEquipped) return;
		const hasScheduledAllArp = options.hasScheduledAllArp === true || options.hasPlannedAllArp === true;
		if (deferBattlePassClaims && battlePassClaimableArp(siteState.battlePass) > 0) {
			const arpReady = battlePassClaimableArp(siteState.battlePass);
			const lockedArp = battlePassLockedArpBoosts(siteState.battlePass);
			todos.push({
				kind: "caution",
				tone: hasScheduledAllArp ? "warn" : "muted",
				text: battlePassArpHoldCautionText(arpReady, lockedArp),
				reasons: [{ text: battlePassArpHoldCautionReason(hasScheduledAllArp) }]
			});
		}
		pushCommunityAllArpGuards(todos, siteState, isLocked, options.hasDeferredAllArp === true, options.allArpLoadout);
	}
	function deferredAllArpTodo(deferred) {
		const { waitMs, unlock } = deferred;
		const parts = [];
		if (unlock.targetHours !== void 0) parts.push(`Before ${unlock.targetHours.toLocaleString()}h`);
		if (unlock.etaMs !== void 0) parts.push(`ETA ${formatCommunityEta(unlock.etaMs)}`);
		parts.push(formatCommunityEventArp(unlock.arpReward));
		return buildEquipTodo({
			headline: `Equip All-ARP% in ${formatMs(waitMs)}`,
			loadout: loadoutLabel(artifactsForDisplay(deferred)),
			reasons: [{ text: parts.join(" · ") }],
			urgency: actionUrgency({
				kind: "schedule",
				readyAtMs: waitMs,
				durationMs: 0,
				...typeof unlock.etaMs === "number" && { deadlineMs: unlock.etaMs },
				arp: unlock.arpReward,
				chain: "equip"
			})
		});
	}
	function pushScheduledAllArpTodos(todos, result, settings, siteState, plan, isNeedsSwap, shouldAddBattlePassEquip, nowMs) {
		const deferredAllArp = result.deferredAllArp;
		if (deferredAllArp && !isSameLoadout(result.best?.artifacts ?? [], deferredAllArp.artifacts)) {
			todos.push(deferredAllArpTodo(deferredAllArp));
			return;
		}
		if (deferredAllArp || !shouldAddBattlePassEquip) return;
		const allArpTodo = battlePassAllArpEquipTodo({
			result,
			settings,
			siteState,
			plan,
			isNeedsSwap,
			nowMs
		});
		if (allArpTodo) todos.push(allArpTodo);
	}
	function isActivityEnabled(settings, key) {
		return settings.activities[key].enabled;
	}
	function isImmediateDiscordUpgrade(plan, best) {
		return plan.now.some((change) => {
			const owned = best.artifacts.find((artifact) => artifact.instanceId === change.artifactId);
			const definition = owned ? getArtifactById(owned.familyId) : void 0;
			return definition?.effectType === ArtifactEffectType.DiscordPoll || definition?.effectType === ArtifactEffectType.AllArpPct;
		});
	}
	function discordPollSlot(options) {
		const { needsSwap, waitMs, nextPostMs, isPollBetterAfterSwap, canNowEquipHelpPoll } = options;
		if (needsSwap && isPollBetterAfterSwap && waitMs < nextPostMs) return waitMs > 0 ? "afterFull" : "afterNow";
		if (needsSwap && canNowEquipHelpPoll) return "afterNow";
		return needsSwap && isPollBetterAfterSwap ? "before" : "other";
	}
	function discordPollTodoText(options) {
		const { slot, bonus, nextPostMs } = options;
		if (slot === "afterFull" || slot === "afterNow") return "Vote Discord Poll";
		const bonusPart = bonus > 0 ? ` (+${String(bonus)} equipped bonus)` : "";
		const nextPost = formatMs(nextPostMs);
		if (slot === "before") return `Vote Discord Poll now — next post in ${nextPost}${bonusPart}`;
		return bonus > 0 ? `Vote Discord Poll (+${String(bonus)} already equipped)` : "Vote Discord Poll";
	}
	function discordPollTodoReasons(slot) {
		return slot === "afterFull" || slot === "afterNow" ? [{ text: "After equipping" }] : void 0;
	}
	function buildDiscordPollAction(options) {
		const { result, settings, siteState, needsSwap, waitMs, nowMs } = options;
		if (!isActivityEnabled(settings, "discordPoll") || hasVotedCurrentDiscordPoll(siteState.arpLog, new Date(nowMs)) || !isActivityAvailable(siteState.caps, "discordPoll")) return;
		const nextPostMs = msUntilNextDiscordPollPost(new Date(nowMs));
		const current = result.current;
		const best = result.best;
		const isPollBetterAfterSwap = activityWindowArp(best, "discordPoll", siteState, nowMs) > activityWindowArp(current, "discordPoll", siteState, nowMs);
		const plan = best === void 0 ? void 0 : planLoadoutChanges(best.artifacts, current, settings, result.slotLocks, nowMs);
		const slot = discordPollSlot({
			needsSwap,
			waitMs,
			nextPostMs,
			isPollBetterAfterSwap,
			canNowEquipHelpPoll: Boolean(best && plan && isImmediateDiscordUpgrade(plan, best))
		});
		const currentBonus = comboBonusForActivity(current, "discordPoll");
		const bestBonus = comboBonusForActivity(best, "discordPoll");
		let phase = "other";
		if (slot === "afterFull" || slot === "afterNow") phase = "after";
		else if (slot === "before") phase = "before";
		const bonus = slot === "other" ? currentBonus : bonusForActivityPhase(phase, currentBonus, bestBonus);
		const chain = slot === "afterFull" || slot === "afterNow" ? "after" : "before";
		const reasons = discordPollTodoReasons(slot);
		const todo = {
			text: discordPollTodoText({
				slot,
				bonus,
				nextPostMs
			}),
			urgency: actionUrgency({
				kind: slot === "afterFull" ? "schedule" : "action",
				readyAtMs: slot === "afterFull" ? waitMs : 0,
				durationMs: 0,
				deadlineMs: nextPostMs,
				arp: BASE_ACTIVITY.discordPollBase + bonus,
				chain
			})
		};
		if (reasons) todo.reasons = reasons;
		if (slot !== "afterFull" && nextPostMs <= 72e5) todo.tone = "warn";
		return {
			slot,
			todo
		};
	}
	function actionTodoToTask(todo, id) {
		const isCaution = todo.kind === "caution";
		const urgency = todo.urgency;
		let kind;
		if (isCaution) kind = "caution";
		else if (urgency?.kind === void 0) kind = todo.tone === "muted" && !todo.loadout ? "info" : "action";
		else kind = urgency.kind;
		const task = {
			id,
			kind,
			value: {},
			timing: {
				readyAtMs: urgency?.readyAtMs ?? 0,
				durationMs: urgency?.durationMs ?? 0
			},
			constraints: {},
			display: { text: todo.text }
		};
		if (urgency?.arp !== void 0) task.value.arp = urgency.arp;
		if (urgency?.deadlineMs !== void 0) task.timing.deadlineMs = urgency.deadlineMs;
		if (urgency?.chain !== void 0) task.constraints.chain = urgency.chain;
		if (todo.startBattlePass === true) task.constraints.pinFirst = true;
		if (todo.loadout !== void 0) task.display.loadout = todo.loadout;
		if (todo.reasons !== void 0 && todo.reasons.length > 0) task.display.reasons = todo.reasons;
		if (todo.tone !== void 0) task.display.tone = todo.tone;
		const action = resolveAction(todo);
		if (action !== void 0) task.action = action;
		return task;
	}
	function resolveAction(todo) {
		if (todo.equipCombo !== void 0) return {
			type: "equip",
			combo: todo.equipCombo
		};
		if (todo.startBattlePass === true) {
			const action = { type: "startBattlePass" };
			if (todo.openHref !== void 0) {
				action.openHref = todo.openHref;
				if (todo.openHrefLabel !== void 0) action.openHrefLabel = todo.openHrefLabel;
			}
			return action;
		}
		if (todo.claimBattlePass === true) return {
			type: "claimBattlePass",
			...todo.claimBattlePassSkipArp === true && { skipArp: true }
		};
		if (todo.openTwitchStream === true) return { type: "openTwitchStream" };
		if (todo.upgradeInstanceId !== void 0) return {
			type: "upgrade",
			instanceId: todo.upgradeInstanceId
		};
		if (todo.openHref !== void 0) return {
			type: "openHref",
			href: todo.openHref,
			...todo.openHrefLabel !== void 0 && { label: todo.openHrefLabel },
			...todo.visitInBackground === true && { visitInBackground: true }
		};
	}
	function taskToActionTodo(task) {
		const todo = { text: task.display.text };
		if (task.kind === "caution") todo.kind = "caution";
		if (task.display.loadout !== void 0) todo.loadout = task.display.loadout;
		if (task.display.reasons !== void 0 && task.display.reasons.length > 0) todo.reasons = task.display.reasons;
		if (task.display.tone !== void 0) todo.tone = task.display.tone;
		if (task.action !== void 0) applyAction(todo, task.action);
		if (task.kind !== "caution") {
			const urgency = {
				kind: task.kind,
				readyAtMs: task.timing.readyAtMs,
				durationMs: task.timing.durationMs
			};
			if (task.timing.deadlineMs !== void 0) urgency.deadlineMs = task.timing.deadlineMs;
			if (task.value.arp !== void 0) urgency.arp = task.value.arp;
			if (task.constraints.chain !== void 0) urgency.chain = task.constraints.chain;
			todo.urgency = urgency;
		}
		return todo;
	}
	function applyAction(todo, action) {
		switch (action.type) {
			case "equip":
				todo.equipCombo = action.combo;
				break;
			case "claimBattlePass":
				todo.claimBattlePass = true;
				if (action.skipArp === true) todo.claimBattlePassSkipArp = true;
				break;
			case "startBattlePass":
				todo.startBattlePass = true;
				if (action.openHref !== void 0) {
					todo.openHref = action.openHref;
					if (action.openHrefLabel !== void 0) todo.openHrefLabel = action.openHrefLabel;
				}
				break;
			case "openTwitchStream":
				todo.openTwitchStream = true;
				break;
			case "upgrade":
				todo.upgradeInstanceId = action.instanceId;
				break;
			case "openHref":
				todo.openHref = action.href;
				if (action.label !== void 0) todo.openHrefLabel = action.label;
				if (action.visitInBackground === true) todo.visitInBackground = true;
		}
	}
	function provideActivities(context) {
		const { sequenced } = context;
		return [
			...sequenced.beforeSwap,
			...sequenced.afterNow,
			...sequenced.afterSwap,
			...sequenced.other
		].map((todo, index) => actionTodoToTask(todo, `activity:${String(index)}`));
	}
	function provideBattlePass(context) {
		const candidates = [];
		const startTodos = [];
		pushStartBattlePassTodo(startTodos, context.siteState);
		for (const todo of startTodos) candidates.push(actionTodoToTask(todo, "bp:start"));
		const claimTodos = [];
		if (context.shouldDeferBattlePassClaim) pushBattlePassTodo(claimTodos, context.siteState, {
			ownsAllArp: context.hasOwnedAllArp,
			hasAllArpEquipped: false,
			afterAllArpEquipped: context.allArpSchedule.hasScheduledAllArp,
			allArpReadyAtMs: context.allArpSchedule.readyAtMs,
			nowMs: context.nowMs
		});
		else pushBattlePassTodo(claimTodos, context.siteState, {
			ownsAllArp: context.hasOwnedAllArp,
			hasAllArpEquipped: context.hasAllArpEquipped,
			seasonEndsBeforeAllArp: context.hasOwnedAllArp && !context.hasAllArpEquipped,
			nowMs: context.nowMs
		});
		for (const [index, todo] of claimTodos.entries()) candidates.push(actionTodoToTask(todo, `bp:claim:${String(index)}`));
		return candidates;
	}
	function pushMarketplaceDiscountPriorityCaution(todos, result) {
		const marketPriority = result.marketplaceDiscountPriority;
		if (!marketPriority?.pending || marketPriority.arpDelta <= 0) return;
		const lossReasons = formatArpLossBreakdownLines$1((marketPriority.arpLossLines ?? []).filter((line) => line.delta > 0).slice(0, 5)).map((text) => ({ text }));
		todos.push({
			kind: "caution",
			tone: "warn",
			text: `Marketplace discount prioritization: ~${String(marketPriority.arpDelta)} ARP left on the table vs ARP-optimal gear this lock`,
			reasons: [...lossReasons, { text: "Delay Steam Quests until after discount gear is on when possible; finish non-delayable dailies listed before the swap" }]
		});
	}
	function doesPlanNeedFreeSlot(context) {
		return context.isNeedsSwap || context.allArpSchedule.hasScheduledAllArp || context.result.deferredAllArp !== void 0 || context.result.deferredSteam !== void 0;
	}
	function provideCautions(context) {
		const candidates = [];
		if (hasElapsedShowroomLock(context.settings, context.result.slotLocks, context.nowMs) && doesPlanNeedFreeSlot(context)) {
			const areActionsOn = areAccountActionsEnabled(context.settings);
			candidates.push(actionTodoToTask({
				kind: "caution",
				tone: "warn",
				text: "24h lock still showing after the timer hit 0",
				reasons: [{ text: areActionsOn ? `Auto-unstick didn't clear it. ${STUCK_SLOT_LOCK_HINT}` : `Enable Account actions to auto-unstick, or ${STUCK_SLOT_LOCK_HINT}` }]
			}, "caution:stuckLock"));
		}
		const mpTodos = [];
		pushMarketplaceDiscountPriorityCaution(mpTodos, context.result);
		for (const todo of mpTodos) candidates.push(actionTodoToTask(todo, "caution:marketplaceDiscount"));
		return candidates;
	}
	function provideDiscordPoll(context) {
		const { discord } = context;
		if (!discord) return [];
		return [actionTodoToTask(discord.todo, "discord:poll")];
	}
	function appendSwapOrPlanEquipTodos(pushEquipCandidate, context) {
		const { result, settings, siteState, best, current, isMatchingLoadout, isLocked, waitMs, isNeedsSwap, hasAllArpEquipped, hasOwnedAllArp, beforeSwapCount, nowMs } = context;
		if (best && isNeedsSwap) {
			const swap = buildSwapEquipTodos({
				best,
				current,
				settings,
				siteState,
				isLocked,
				waitMs,
				beforeSwapCount,
				upgrades: result.upgrades,
				isPreloadNextUtcDay: result.preloadNextUtcDay === true,
				nowMs,
				...result.slotLocks && { slotLocks: result.slotLocks },
				...result.deferredSteam && { deferredSteam: result.deferredSteam }
			});
			for (const todo of swap.immediate) pushEquipCandidate(todo, "swapNow");
			for (const todo of swap.later) pushEquipCandidate(todo, "swapLater");
			return;
		}
		const equipTodos = [];
		pushEquipPlanTodos(equipTodos, {
			best,
			siteState,
			isMatchingLoadout,
			isLocked,
			waitMs,
			hasOwnedAllArp,
			hasAllArpEquipped,
			upgrades: result.upgrades
		});
		for (const todo of equipTodos) pushEquipCandidate(todo, "plan");
	}
	function provideEquip(context) {
		const candidates = [];
		const { result, settings, siteState, best, isLocked, plan, waitMs, isNeedsSwap, hasAllArpEquipped, hasOwnedAllArp, shouldDeferBattlePassClaim, hasPlannedAllArp, allArpSchedule, nowMs } = context;
		let equipTodoIndex = 0;
		function pushEquipCandidate(todo, label) {
			candidates.push(actionTodoToTask(todo, `equip:${label}:${String(equipTodoIndex++)}`));
		}
		const lockedCeTodos = [];
		pushLockedCommunityAllArpTodos(lockedCeTodos, {
			siteState,
			isLocked,
			waitMs,
			hasOwnedAllArp,
			hasAllArpEquipped,
			nowMs
		});
		const hasLockedCeAllArp = lockedCeTodos.some((todo) => todo.tone === "warn");
		for (const todo of lockedCeTodos) pushEquipCandidate(todo, "lockedCe");
		appendSwapOrPlanEquipTodos(pushEquipCandidate, context);
		const guardTodos = [];
		pushAllArpGuardTodos(guardTodos, siteState, {
			ownsAllArp: hasOwnedAllArp,
			hasAllArpEquipped,
			isLocked,
			deferBattlePassClaims: shouldDeferBattlePassClaim,
			hasPlannedAllArp,
			hasDeferredAllArp: result.deferredAllArp !== void 0,
			hasScheduledAllArp: allArpSchedule.hasScheduledAllArp || hasLockedCeAllArp,
			allArpLoadout: result.allArpLoadout
		});
		for (const todo of guardTodos) pushEquipCandidate(todo, "guard");
		if (result.deferredFlats && result.deferredFlats.artifacts.length > 0) pushEquipCandidate(deferredFlatsTodo(result.deferredFlats, siteState, nowMs), "deferredFlats");
		if (result.deferredSteam && !shouldFoldDeferredSteam(best, result.deferredSteam, isNeedsSwap)) pushEquipCandidate(deferredSteamTodo(result.deferredSteam, siteState, nowMs), "deferredSteam");
		const scheduledTodos = [];
		pushScheduledAllArpTodos(scheduledTodos, result, settings, siteState, plan, isNeedsSwap, allArpSchedule.shouldAddEquipTodo, nowMs);
		for (const todo of scheduledTodos) pushEquipCandidate(todo, "scheduledAllArp");
		return candidates;
	}
	function isCautionTodo(todo) {
		return todo.kind === "caution";
	}
	function computePlanContext(result, settings, siteState, nowMs) {
		const best = result.best;
		const current = result.current;
		const isMatchingLoadout = isSameLoadout(best?.artifacts, current?.artifacts);
		const isLocked = hasAnySlotOnCooldown({
			...current !== void 0 && { current },
			...result.slotLocks !== void 0 && { slotLocks: result.slotLocks }
		});
		const plan = best ? planLoadoutChanges(best.artifacts, current, settings, result.slotLocks, nowMs) : void 0;
		const waitMs = plan?.waitMs ?? maxSlotCooldownMs(settings, current, result.slotLocks, nowMs);
		const isNeedsSwap = Boolean(best && !isMatchingLoadout);
		const hasAllArpEquipped = result.hasAllArpEquipped === true || (current?.allArpPct ?? 0) > 0;
		const hasOwnedAllArp = result.hasAllArpOwned === true || hasAllArpEquipped || (result.allArpLoadout?.allArpPct ?? 0) > 0 || (best?.allArpPct ?? 0) > 0 || result.alternatives.some((combo) => combo.allArpPct > 0);
		const shouldDeferBattlePassClaim = result.deferBattlePassClaims === true;
		const hasPlannedAllArp = (best?.allArpPct ?? 0) > 0;
		const communityEvent = siteState.communityEvent;
		const allArpSchedule = battlePassAllArpSchedule({
			result,
			plan,
			isNeedsSwap,
			settings,
			waitMs,
			hasPlannedAllArp,
			shouldDeferBattlePassClaim,
			nowMs,
			hasCePersonalAllArpHold: hasOwnedAllArp && !hasAllArpEquipped && communityEvent !== void 0 && canEarnCommunityEventArp(communityEvent) && breakDownCommunityEventPending(communityEvent).waitingPersonalArp > 0
		});
		const sequenced = buildSequencedActivityTodos(result, settings, siteState, {
			needsSwap: isNeedsSwap,
			waitMs,
			nowMs
		});
		const discord = buildDiscordPollAction({
			result,
			settings,
			siteState,
			needsSwap: isNeedsSwap,
			waitMs,
			nowMs
		});
		return {
			result,
			settings,
			siteState,
			nowMs,
			best,
			current,
			isMatchingLoadout,
			isLocked,
			plan,
			waitMs,
			isNeedsSwap,
			hasAllArpEquipped,
			hasOwnedAllArp,
			shouldDeferBattlePassClaim,
			hasPlannedAllArp,
			allArpSchedule,
			sequenced,
			discord,
			beforeSwapCount: sequenced.beforeSwap.length + (discord?.slot === "before" ? 1 : 0)
		};
	}
	function isEquipChainTask(task) {
		return task.constraints.chain === "equip" || task.action?.type === "equip";
	}
	function wireEquipConstraints(candidates) {
		const equipTasks = candidates.filter((task) => isEquipChainTask(task));
		if (equipTasks.length === 0) return candidates;
		const allEquipIds = equipTasks.map((task) => task.id);
		return candidates.map((task) => {
			if (task.constraints.chain === "before") return {
				...task,
				constraints: {
					...task.constraints,
					before: [...task.constraints.before ?? [], ...allEquipIds]
				}
			};
			if (task.constraints.chain === "after") {
				const readyBy = task.timing.readyAtMs;
				const relevantEquipIds = equipTasks.filter((equip) => equip.timing.readyAtMs <= readyBy).map((equip) => equip.id);
				if (relevantEquipIds.length === 0) return task;
				return {
					...task,
					constraints: {
						...task.constraints,
						after: [...task.constraints.after ?? [], ...relevantEquipIds]
					}
				};
			}
			return task;
		});
	}
	function buildPlanInternal(result, settings, siteState, nowMs) {
		const context = computePlanContext(result, settings, siteState, nowMs);
		const { ordered, trace } = rank(wireEquipConstraints(PLAN_PROVIDERS.flatMap((provider) => provider(context))), lifetimeArpPolicy);
		debugRankTrace({
			ordered,
			trace
		});
		const todos = ordered.map((task) => taskToActionTodo(task));
		if (todos.length === 0) return {
			todos: [EMPTY_TODO],
			trace
		};
		return {
			todos,
			trace
		};
	}
	function buildActionPlanDetailed(result, settings, siteState, nowMs = Date.now()) {
		return buildPlanInternal(result, settings, siteState, nowMs);
	}
	function isKeepingCurrentLoadout(todos) {
		return todos.find((todo) => !isCautionTodo(todo))?.urgency?.chain !== "equip";
	}
	function formatSigned(value) {
		return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
	}
	function formatPct(value) {
		const pct = value * 100;
		const abs = Math.abs(pct);
		const rounded = Number.isSafeInteger(abs) ? String(abs) : abs.toFixed(1);
		return `${pct < 0 ? "−" : "+"}${rounded}%`;
	}
	function describeNumericEffect(type, value) {
		switch (type) {
			case ArtifactEffectType.SteamQuests: return { effect: `${formatSigned(value)} Steam Quests ARP` };
			case ArtifactEffectType.WatchTwitch: {
				const cap = BASE_ACTIVITY.watchTwitchBasePerDay + value;
				return {
					effect: `${formatSigned(value)} Watch Twitch ARP`,
					detail: `Raises the daily Twitch cap to ${cap} (1 ARP/min).`
				};
			}
			case ArtifactEffectType.DailyCalendar: return { effect: `${formatSigned(value)} Daily Calendar ARP` };
			case ArtifactEffectType.TimeOnSite: return { effect: `${formatSigned(value)} Time on Site ARP` };
			case ArtifactEffectType.DiscordPoll: return { effect: `${formatSigned(value)} Discord Poll ARP` };
			case ArtifactEffectType.MarketDiscountPct: return { effect: `${Math.round(Math.abs(value) * 100)}% Game Vault / marketplace discount` };
			case ArtifactEffectType.AllArpPct: return {
				effect: `${formatPct(value)} All ARP`,
				detail: value > 0 ? "Multiplies ARP from activities and claims while equipped." : "Reduces All ARP while this is equipped."
			};
			case ArtifactEffectType.CommunityPlaytimePct: return { effect: `${formatPct(value)} Community Event playtime` };
			default: return { effect: "No ARP bonus" };
		}
	}
	function describeDefinitionEffect(definition, tier) {
		const raw = definition.effects[tier];
		if (definition.effectType === ArtifactEffectType.UsernameColor) return { effect: typeof raw === "string" && raw.length > 0 ? `Username color: ${raw}` : "Username color" };
		if (definition.effectType === ArtifactEffectType.None) return { effect: "No ARP bonus" };
		return typeof raw === "number" ? describeNumericEffect(definition.effectType, raw) : { effect: "No ARP bonus" };
	}
	function describeSetEffects(set) {
		return set.effects.map((effect) => {
			return effect.unit === "cosmetic" ? "username color" : describeNumericEffect(effect.type, effect.value).effect;
		}).join(", ");
	}
	function artifactSetForFamily(familyId) {
		return ARTIFACT_SETS.find((set) => set.unconfirmed !== true && set.memberIds.includes(familyId));
	}
	function artifactTipCopy(definition, tier, displayName) {
		const described = describeDefinitionEffect(definition, tier);
		const set = artifactSetForFamily(definition.id);
		const copy = {
			title: displayName,
			meta: `${definition.category} · ${TIER_LABELS[tier]}`,
			effect: described.effect
		};
		if (described.detail) copy.detail = described.detail;
		if (set) copy.setBonus = `Set: ${set.name} — ${describeSetEffects(set)} when all 3 are equipped`;
		return copy;
	}
	function artifactTipSpan(copy, visibleName) {
		const detailAttribute = copy.detail ? ` data-tip-detail="${escapeHtml(copy.detail)}"` : "";
		const bonusAttribute = copy.setBonus ? ` data-tip-set="${escapeHtml(copy.setBonus)}"` : "";
		const aria = [
			copy.title,
			copy.meta,
			copy.effect,
			copy.detail,
			copy.setBonus
		].filter((part) => Boolean(part)).join(". ");
		return `<span class="ao-artifact-tip" data-tip-title="${escapeHtml(copy.title)}" data-tip-meta="${escapeHtml(copy.meta)}" data-tip-effect="${escapeHtml(copy.effect)}"${detailAttribute}${bonusAttribute} aria-label="${escapeHtml(aria)}">${escapeHtml(visibleName)}</span>`;
	}
	function nextArtifactNameMatch(text, entries) {
		let match;
		for (const entry of entries) {
			const index = text.indexOf(entry.name);
			if (index === -1) continue;
			if (!match || index < match.index || index === match.index && entry.name.length > match.entry.name.length) match = {
				index,
				entry
			};
		}
		return match;
	}
	function wrapArtifactNames(text) {
		const entries = listArtifactNameEntries();
		let remaining = text;
		let html = "";
		while (remaining.length > 0) {
			const match = nextArtifactNameMatch(remaining, entries);
			if (!match) {
				html += escapeHtml(remaining);
				break;
			}
			html += escapeHtml(remaining.slice(0, match.index));
			const name = remaining.slice(match.index, match.index + match.entry.name.length);
			html += artifactTipSpan(artifactTipCopy(match.entry.definition, match.entry.tier, name), name);
			remaining = remaining.slice(match.index + match.entry.name.length);
		}
		return html;
	}
	function ensureArtifactTipFloat() {
		ensureOptimizerStyles();
		let tip = document.querySelector(`#${ARTIFACT_TIP_ID}`);
		if (tip) return tip;
		tip = document.createElement("div");
		tip.id = ARTIFACT_TIP_ID;
		tip.setAttribute("role", "tooltip");
		tip.hidden = true;
		document.body.append(tip);
		return tip;
	}
	function hideArtifactTip() {
		const tip = document.querySelector(`#${ARTIFACT_TIP_ID}`);
		if (!tip) return;
		tip.hidden = true;
		tip.replaceChildren();
	}
	function renderTipFloat(copy) {
		const detail = copy.detail ? `<div class="ao-artifact-tip-detail">${escapeHtml(copy.detail)}</div>` : "";
		const bonusHtml = copy.setBonus ? `<div class="ao-artifact-tip-set">${escapeHtml(copy.setBonus)}</div>` : "";
		return `
    <div class="ao-artifact-tip-name">${escapeHtml(copy.title)}</div>
    <div class="ao-artifact-tip-meta">${escapeHtml(copy.meta)}</div>
    <div class="ao-artifact-tip-effect">${escapeHtml(copy.effect)}</div>
    ${detail}
    ${bonusHtml}
  `;
	}
	function showArtifactTip(trigger) {
		const title = trigger.dataset.tipTitle;
		const meta = trigger.dataset.tipMeta;
		const effect = trigger.dataset.tipEffect;
		if (!title || !meta || !effect) return;
		const tip = ensureArtifactTipFloat();
		tip.innerHTML = renderTipFloat({
			title,
			meta,
			effect,
			...trigger.dataset.tipDetail && { detail: trigger.dataset.tipDetail },
			...trigger.dataset.tipSet && { setBonus: trigger.dataset.tipSet }
		});
		tip.hidden = false;
		const gap = 8;
		const rect = trigger.getBoundingClientRect();
		const tipRect = tip.getBoundingClientRect();
		let top = rect.bottom + gap;
		let left = rect.left;
		if (top + tipRect.height > window.innerHeight - gap) top = rect.top - tipRect.height - gap;
		if (left + tipRect.width > window.innerWidth - gap) left = window.innerWidth - tipRect.width - gap;
		if (left < gap) left = gap;
		if (top < gap) top = gap;
		tip.style.top = `${top}px`;
		tip.style.left = `${left}px`;
	}
	function tipTriggerFrom(target) {
		if (!(target instanceof Element)) return;
		const trigger = target.closest(".ao-artifact-tip");
		return trigger instanceof HTMLElement ? trigger : void 0;
	}
	function bindWindowTipDismiss() {
		if (document.documentElement.dataset.aoTipWatch === "1") return;
		document.documentElement.dataset.aoTipWatch = "1";
		window.addEventListener("scroll", hideArtifactTip, { capture: true });
		window.addEventListener("resize", hideArtifactTip);
		document.addEventListener("keydown", (event) => {
			if (event.key === "Escape") hideArtifactTip();
		});
	}
	function bindArtifactTips(root) {
		if (boundTipRoots.has(root)) return;
		boundTipRoots.add(root);
		bindWindowTipDismiss();
		root.addEventListener("pointerover", (event) => {
			if (!(event instanceof PointerEvent)) return;
			const trigger = tipTriggerFrom(event.target ?? void 0);
			if (trigger) showArtifactTip(trigger);
		});
		root.addEventListener("pointerout", (event) => {
			if (!(event instanceof PointerEvent)) return;
			const from = tipTriggerFrom(event.target ?? void 0);
			const to = tipTriggerFrom(event.relatedTarget ?? void 0);
			if (from && from !== to) hideArtifactTip();
		});
	}
	function actionTodoToneClass(tone) {
		if (tone === "warn") return " ao-todo-warn";
		return tone === "muted" ? " ao-todo-muted" : "";
	}
	function renderActionTodoBody(todo) {
		const parts = [`<span class="ao-todo-headline">${wrapArtifactNames(todo.text)}</span>`];
		if (todo.loadout) parts.push(`<span class="ao-todo-loadout">${wrapArtifactNames(todo.loadout)}</span>`);
		if (todo.reasons && todo.reasons.length > 0) {
			const items = todo.reasons.map((reason) => {
				const detail = reason.detail ? `<div class="ao-todo-reason-detail">${wrapArtifactNames(reason.detail)}</div>` : "";
				return `<li><div class="ao-todo-reason-text">${wrapArtifactNames(reason.text)}</div>${detail}</li>`;
			}).join("");
			parts.push(`<ul class="ao-todo-reasons">${items}</ul>`);
		}
		return parts.join("");
	}
	function renderAccountTodoButton(todo) {
		if (todo.equipCombo) {
			const label = todo.equipCombo === "allArp" ? "Equip All-ARP%" : "Equip";
			return `<button type="button" class="ao-equip-btn" data-equip="${todo.equipCombo}">${label}</button>`;
		}
		if (todo.upgradeInstanceId !== void 0) return `<button type="button" class="ao-upgrade-btn" data-id="${String(todo.upgradeInstanceId)}">Upgrade</button>`;
		if (todo.startBattlePass === true) return "<button type=\"button\" class=\"ao-start-bp-btn\">Start Battle Pass</button>";
		if (todo.claimBattlePass === true) return `<button type="button" class="ao-claim-btn"${todo.claimBattlePassSkipArp === true ? " data-skip-arp=\"1\"" : ""}>${battlePassClaimButtonLabel(todo.claimBattlePassSkipArp === true)}</button>`;
		return "";
	}
	function renderTodoActionButton(todo, options = {}) {
		if (todo.openTwitchStream === true) return "<button type=\"button\" class=\"ao-twitch-btn\">Open stream</button>";
		if (todo.startBattlePass === true && options.allowAccountActions === true) return renderAccountTodoButton(todo);
		if (todo.openHref) {
			const visit = todo.visitInBackground === true ? " data-visit=\"1\"" : "";
			const label = todo.openHrefLabel ?? "Open";
			return `<button type="button" class="ao-ach-open-btn" data-href="${escapeHtml(todo.openHref)}"${visit}>${escapeHtml(label)}</button>`;
		}
		return options.allowAccountActions === true ? renderAccountTodoButton(todo) : "";
	}
	function renderActionPlanContents(todos, options = {}) {
		const cautions = todos.filter((todo) => isCautionTodo(todo));
		const steps = todos.filter((todo) => !isCautionTodo(todo));
		const cautionHtml = cautions.map((todo) => {
			return `<div class="ao-caution${actionTodoToneClass(todo.tone)}" role="note">${renderActionTodoBody(todo)}</div>`;
		}).join("");
		const items = steps.map((todo, index) => {
			return `<li class="ao-todo-item${actionTodoToneClass(todo.tone)}"><span class="ao-todo-index">${String(index + 1)}.</span><div class="ao-todo-text">${renderActionTodoBody(todo)}</div>${renderTodoActionButton(todo, options)}</li>`;
		}).join("");
		const listHtml = steps.length > 0 ? `<ul class="ao-todo-list">${items}</ul>` : "";
		return `
    <div class="ao-heading">${escapeHtml(options.heading ?? "What to do")}</div>
    ${cautionHtml}
    ${listHtml}
  `;
	}
	function truncateHeadline(text, max = 72) {
		const trimmed = text.trim();
		return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}…`;
	}
	function readyAtMsFromReasons(reasons, todo) {
		const readyToken = reasons.find((reason) => reason.startsWith("readyAt:"));
		return readyToken ? Number(readyToken.slice(8)) : todo?.urgency?.readyAtMs;
	}
	function explainSchedule(readyAtMs) {
		return readyAtMs !== void 0 && readyAtMs > 0 ? `Waiting — ready in ${formatMs(readyAtMs)}` : "Scheduled for later";
	}
	function explainTiming(reasons, todo) {
		const readyAtMs = readyAtMsFromReasons(reasons, todo);
		if (reasons.includes("kind:schedule") || readyAtMs !== void 0 && readyAtMs > 0) return explainSchedule(readyAtMs);
		if (readyAtMs === 0 || reasons.includes("kind:action")) return "Ready now";
		if (reasons.includes("kind:info")) return "Informational";
	}
	function explainChainPosition(reasons) {
		if (reasons.includes("chain:before")) return "Before the loadout swap";
		if (reasons.includes("chain:equip")) return "Loadout swap step";
		if (reasons.includes("chain:after")) return "After the loadout swap";
	}
	function explainPredecessors(reasons, headlinesByTaskId) {
		const parts = [];
		for (const reason of reasons) {
			if (!reason.startsWith("after:")) continue;
			const predecessor = headlinesByTaskId.get(reason.slice(6));
			parts.push(predecessor ? `After “${truncateHeadline(predecessor, 40)}”` : "After an earlier step");
		}
		return parts;
	}
	function explainArpStake(reasons) {
		const arpToken = reasons.find((reason) => reason.startsWith("arp:"));
		if (!arpToken) return;
		const arp = Number(arpToken.slice(4));
		return Number.isFinite(arp) && arp > 0 ? `~${String(Math.round(arp))} ARP at stake` : void 0;
	}
	function explainDecidedBy(reasons) {
		const decidedBy = reasons.find((reason) => reason.startsWith("decidedBy:"))?.slice(10);
		return decidedBy ? DECIDED_BY_PHRASE[decidedBy] : void 0;
	}
	function pushPhrase(parts, phrase) {
		if (phrase) parts.push(phrase);
	}
	function explainRankDecision(decision, todo, headlinesByTaskId) {
		const reasons = decision.reasons;
		if (todo?.kind === "caution" || reasons.includes("kind:caution")) return "Warning — shown above the numbered steps";
		const parts = [];
		if (reasons.includes("pinFirst")) parts.push("First — do this before anything else");
		pushPhrase(parts, explainTiming(reasons, todo));
		pushPhrase(parts, explainChainPosition(reasons));
		parts.push(...explainPredecessors(reasons, headlinesByTaskId));
		pushPhrase(parts, explainArpStake(reasons));
		pushPhrase(parts, explainDecidedBy(reasons));
		if (reasons.includes("constraintCycle")) parts.push("Dependency loop broken by ARP rules");
		const unique = [...new Set(parts.filter((part) => part.length > 0))];
		return unique.length > 0 ? unique.join(" · ") : "Ranked by lifetime ARP rules";
	}
	function renderRankTrace(trace, todos) {
		if (trace.length === 0) return "";
		const headlinesByTaskId = new Map();
		for (const [index, decision] of trace.entries()) {
			const todo = todos[index];
			headlinesByTaskId.set(decision.taskId, todo?.text ?? decision.taskId);
		}
		return `
    <details class="ao-status-details ao-rank-trace">
      <summary class="ao-muted">Why this order?</summary>
      <ul class="ao-todo-list ao-trace-list">${trace.map((decision, index) => {
			const todo = todos[index];
			const headline = truncateHeadline(todo?.text ?? decision.taskId);
			const why = explainRankDecision(decision, todo, headlinesByTaskId);
			return `<li class="ao-trace-item"><span class="ao-todo-index">${String(index + 1)}.</span><div class="ao-todo-text"><span class="ao-todo-headline">${wrapArtifactNames(headline)}</span><div class="ao-todo-reason-detail">${escapeHtml(why)}</div></div></li>`;
		}).join("")}</ul>
    </details>
  `;
	}
	function renderActionPlan(todos, options = {}) {
		const traceHtml = options.trace ? renderRankTrace(options.trace, todos) : "";
		return `<div id="ao-action-plan">${renderActionPlanContents(todos, options)}${traceHtml}</div>`;
	}
	function linkUsername(snapshot) {
		try {
			return readPageUsername() ?? snapshot?.username;
		} catch {
			return snapshot?.username;
		}
	}
	function isAchievementEarned(snapshot, id) {
		return snapshot?.items[id]?.isEarned === true;
	}
	function isAchievementKnownUnearned(snapshot, id) {
		return snapshot?.items[id]?.isEarned === false;
	}
	function nextUnearnedInGroup(snapshot, group) {
		const chain = ACHIEVEMENTS.filter((achievement) => achievement.group === group).toSorted((left, right) => left.rank - right.rank);
		if (!chain.some((achievement) => snapshot?.items[achievement.id] !== void 0)) return;
		const maxEarnedRank = Math.max(0, ...chain.filter((achievement) => isAchievementEarned(snapshot, achievement.id)).map((achievement) => achievement.rank));
		return chain.find((achievement) => achievement.rank > maxEarnedRank && isAchievementKnownUnearned(snapshot, achievement.id));
	}
	function collectNextUnearned(snapshot) {
		if (!snapshot || Object.keys(snapshot.items).length === 0) return [];
		const seenGroups = new Set();
		const nexts = [];
		for (const achievement of ACHIEVEMENTS) {
			if (seenGroups.has(achievement.group)) continue;
			seenGroups.add(achievement.group);
			const next = nextUnearnedInGroup(snapshot, achievement.group);
			if (next && next.coveredByActionPlan !== true) nexts.push(next);
		}
		return nexts;
	}
	function isSatisfiedForCurrentInterval(achievement, settings, cooldowns, today) {
		const key = achievement.automation;
		if (key === void 0 || !isAchievementAutomationEnabled(settings, key)) return false;
		if (key === "profileCosmetics") {
			if (BORDER_GROUPS.has(achievement.group)) return cooldowns.borderRotatedDate === today;
			if (AVATAR_GROUPS.has(achievement.group)) return cooldowns.avatarRotatedDate === today;
			return false;
		}
		if (key === "visitPages") return cooldowns.visitPagesDate === today;
		if (key === "gameVault") return cooldowns.gameVaultDate === today;
		return false;
	}
	function resolveAchievementHref(href, username) {
		return username && href.includes("{username}") ? href.split("{username}").join(encodeURIComponent(username)) : href;
	}
	function attachTodoHref(todo, achievement, options) {
		if (!achievement.href) return;
		const resolvedHref = resolveAchievementHref(achievement.href, options.username);
		if (options.canAutomate && achievement.automation === "profileCosmetics") {
			todo.tone = "muted";
			todo.reasons = [{ text: `${achievement.hint} Runs automatically on Refresh.` }];
			todo.openHref = resolvedHref;
			todo.openHrefLabel = "Open if stuck";
			return;
		}
		todo.openHref = resolvedHref;
		todo.openHrefLabel = options.canAutomate ? `${achievement.hrefLabel ?? "Open"} now` : achievement.hrefLabel ?? "Open";
		if (options.canVisitInBackground) todo.visitInBackground = true;
	}
	function relayPostProgressHint(achievement, snapshot) {
		if (!snapshot || achievement.group !== "relay-post") return;
		const target = relayPostTargetForId(achievement.id);
		if (target === void 0) return;
		const { count, isEstimate } = effectiveRelayPostCount(snapshot.relayPostCount, snapshot.items, snapshot.relayPostCreditedCount);
		if (snapshot.relayPostCount === void 0 && snapshot.relayPostCreditedCount === void 0 && count <= 0) return;
		const countLabel = isEstimate ? `~${String(count)}` : String(count);
		const reasonExtra = isEstimate ? ` About ${String(count)} credited so far (live list can under-count after deletes).` : ` You've posted ${String(count)} so far.`;
		return {
			text: `${achievement.title} (${countLabel}/${String(target)})`,
			reason: `${achievement.hint}${reasonExtra}`
		};
	}
	function relayReactProgressHint(achievement, snapshot) {
		if (!snapshot || achievement.group !== "relay-react") return;
		const target = relayReactTargetForId(achievement.id);
		const credited = snapshot.relayReactCreditedCount;
		if (target === void 0 || credited === void 0 || credited <= 0) return;
		return {
			text: `${achievement.title} (${String(credited)}/${String(target)})`,
			reason: `${achievement.hint} About ${String(credited)} thumbs-up credited so far.`
		};
	}
	function buildTodo(achievement, settings, snapshot, username) {
		const canAutomate = achievement.automation !== void 0 && isAchievementAutomationEnabled(settings, achievement.automation);
		const canVisitInBackground = canAutomate && achievement.automation !== "profileCosmetics";
		const relayProgress = relayPostProgressHint(achievement, snapshot) ?? relayReactProgressHint(achievement, snapshot);
		const todo = {
			text: relayProgress?.text ?? achievement.title,
			reasons: [{ text: relayProgress?.reason ?? achievement.hint }],
			tone: achievement.kind === "inform" ? "muted" : "default",
			urgency: {
				kind: achievement.kind === "inform" ? "info" : "action",
				readyAtMs: 0,
				durationMs: 0
			}
		};
		attachTodoHref(todo, achievement, {
			canAutomate,
			canVisitInBackground,
			...username !== void 0 && { username }
		});
		if (achievement.group === "relay-post" && snapshot?.userId !== void 0) {
			todo.openHref = relayPostsUserPath(snapshot.userId);
			todo.openHrefLabel = "Open your Relay posts";
		}
		return todo;
	}
	function progressNeededTodo(snapshot) {
		const href = resolveAchievementsUrl(linkUsername(snapshot));
		const todo = {
			text: "Load achievement progress",
			reasons: [{ text: "We fetch your achievements page in the background (like Battle Pass). If this stays, use the button to retry or open the page." }],
			urgency: {
				kind: "action",
				readyAtMs: 0,
				durationMs: 0
			}
		};
		if (href) {
			todo.openHref = href;
			todo.openHrefLabel = "Load progress";
			todo.visitInBackground = true;
		}
		return todo;
	}
	function emptyTodos(snapshot) {
		if (!snapshot || Object.keys(snapshot.items).length === 0) return [progressNeededTodo(snapshot)];
		return [{
			tone: "muted",
			text: "No extra achievement steps — daily ARP work already covers the rest",
			urgency: {
				kind: "info",
				readyAtMs: 0,
				durationMs: 0
			}
		}];
	}
	function aboutMeWaitingTodo(achievement) {
		return {
			text: achievement.title,
			reasons: [{ text: "Submitted this month — waiting for credit" }],
			tone: "muted",
			urgency: {
				kind: "info",
				readyAtMs: 0,
				durationMs: 0
			}
		};
	}
	function isAboutMeWaitingCredit(achievement, snapshot, cooldowns, thisMonth) {
		return achievement.id === ABOUT_ME_ID && cooldowns.aboutMeSubmittedMonth === thisMonth && !isAchievementEarned(snapshot, ABOUT_ME_ID);
	}
	function pushCapped(list, todo, max) {
		if (list.length < max) list.push(todo);
	}
	function buildAchievementTodos(snapshot, settings, cooldowns = {}) {
		const actions = [];
		const infos = [];
		const today = utcDateString();
		const thisMonth = utcMonthString();
		const collected = collectNextUnearned(snapshot).filter((next) => !isSatisfiedForCurrentInterval(next, settings, cooldowns, today));
		for (const next of collected) {
			if (isAboutMeWaitingCredit(next, snapshot, cooldowns, thisMonth)) {
				pushCapped(infos, aboutMeWaitingTodo(next), MAX_INFORM_TODOS);
				continue;
			}
			const todo = buildTodo(next, settings, snapshot, linkUsername(snapshot));
			if (next.kind === "inform") {
				pushCapped(infos, todo, MAX_INFORM_TODOS);
				continue;
			}
			pushCapped(actions, todo, MAX_ACTION_TODOS);
		}
		return actions.length === 0 && infos.length === 0 ? emptyTodos(snapshot) : [...actions, ...infos];
	}
	function achievementProgressLabel(snapshot) {
		return !snapshot || snapshot.totalCount <= 0 ? "progress unknown" : `${snapshot.earnedCount}/${snapshot.totalCount} earned`;
	}
	function achievementUpdatedLabel(snapshot) {
		const scrapedAt = snapshot?.scrapedAt;
		if (!scrapedAt) return "Updated: never";
		const at = Date.parse(scrapedAt);
		if (Number.isNaN(at) || at <= 0) return "Updated: never";
		return `Updated: ${new Date(at).toLocaleString()}`;
	}
	function renderSwitch(options) {
		return `
      <label class="ao-switch${options.isSmall === true ? " ao-switch-sm" : ""}">
        <span class="ao-switch-copy">
          <span class="ao-switch-title">${escapeHtml(options.title)}</span>
          <span class="ao-switch-hint">${escapeHtml(options.hint)}</span>
        </span>
        <input type="checkbox" id="${escapeHtml(options.id)}" class="ao-switch-input" ${options.isChecked ? "checked" : ""}/>
        <span class="ao-switch-track" aria-hidden="true"><span class="ao-switch-knob"></span></span>
      </label>`;
	}
	function renderCategoryAutomationSwitches(settings) {
		return `<div class="ao-ach-autos">${ACHIEVEMENT_AUTOMATION_KEYS.map((key) => {
			const copy = ACHIEVEMENT_AUTOMATION_COPY[key];
			return renderSwitch({
				id: `ao-ach-auto-${key}`,
				title: copy.title,
				hint: copy.hint,
				isChecked: settings.automations[key],
				isSmall: true
			});
		}).join("")}</div>`;
	}
	function renderAchievementHelperSwitch(isEnabled) {
		return renderSwitch({
			id: "ao-achievements-enabled",
			title: "Achievements helper",
			hint: "Show what to do next for unearned achievements. Turn on Run automatically to visit pages in the background.",
			isChecked: isEnabled
		});
	}
	function renderAchievementAutoControls(settings, options = {}) {
		const isAutoOn = areAchievementAutomationsEnabled(settings);
		const master = renderSwitch({
			id: "ao-ach-run-automatically",
			title: "Run automatically",
			hint: "Master switch for which background achievement work may run on page load or Refresh. Toggles only save settings — they do not start work. Does not spend ARP.",
			isChecked: isAutoOn
		});
		if (options.masterOnly === true) return master;
		return `
    ${master}
    <div class="ao-ach-sub${isAutoOn ? "" : " ao-ach-sub--off"}">
      ${renderCategoryAutomationSwitches(settings)}
    </div>`;
	}
	function renderAchievementsPanel(options) {
		if (!options.isEnabled) return "";
		const todos = buildAchievementTodos(options.snapshot, options.settings, options.cooldowns ?? {});
		const progress = achievementProgressLabel(options.snapshot);
		const updated = achievementUpdatedLabel(options.snapshot);
		const contents = renderActionPlanContents(todos, { heading: `Achievements · ${progress}` });
		return `
    <div id="ao-achievements">
      <div class="ao-muted">${escapeHtml(updated)}</div>
      ${contents}
    </div>
  `;
	}
	function renderAchievementsControlBlock(options) {
		if (!options.isHelperEnabled) return "";
		return renderAchievementsPanel({
			snapshot: options.snapshot,
			settings: options.settings,
			isEnabled: true,
			...options.cooldowns !== void 0 && { cooldowns: options.cooldowns }
		});
	}
	async function fetchAndMaybeScrapeAchievements(href) {
		const response = await fetch(href, { headers: { Accept: "text/html" } });
		if (!response.ok) throw new Error(`GET ${href} failed: ${String(response.status)}`);
		const path = new URL(href, location.origin).pathname;
		if (!isAchievementsPage(path)) return;
		const snapshot = scrapeAchievementsFromDocument(new DOMParser().parseFromString(await response.text(), "text/html"), { pathHint: path });
		if (Object.keys(snapshot.items).length > 0) await saveAchievementSnapshot(snapshot);
	}
	function bindAchievementOpenButtons(root, onVisited) {
		for (const button of root.querySelectorAll(".ao-ach-open-btn")) button.addEventListener("click", () => {
			const href = button.dataset.href;
			if (!href) return;
			if (button.dataset.visit === "1") {
				(async () => {
					try {
						await fetchAndMaybeScrapeAchievements(href);
						showAoToast(href.includes("/achievements") || href === resolveAchievementsUrl() ? "Achievement progress updated." : "Visited page for achievement progress.");
						await onVisited?.();
					} catch (error) {
						console.warn("[Achievements] Visit failed", href, error);
						location.assign(href);
					}
				})();
				return;
			}
			location.assign(href);
		});
	}
	function syncAchievementAutoEnabled(root, isOn) {
		const sub = root.querySelector(".ao-ach-sub");
		if (!sub) return;
		sub.classList.toggle("ao-ach-sub--off", !isOn);
	}
	function bindAchievementHelperSwitch(root, onChanged) {
		root.querySelector("#ao-achievements-enabled")?.addEventListener("change", (event) => {
			const input = event.currentTarget;
			if (!(input instanceof HTMLInputElement)) return;
			(async () => {
				await saveArtifactSettings({ achievementsEnabled: input.checked });
				await onChanged();
			})();
		});
	}
	function bindAchievementAutomationSwitches(root, onSettingsChanged) {
		root.querySelector("#ao-ach-run-automatically")?.addEventListener("change", (event) => {
			const input = event.currentTarget;
			if (!(input instanceof HTMLInputElement)) return;
			(async () => {
				if (!input.checked) {
					await saveAchievementSettings({ runAutomatically: false });
					syncAchievementAutoEnabled(root, false);
					await onSettingsChanged?.();
					return;
				}
				await saveArtifactSettings({ achievementsEnabled: true });
				await saveAchievementSettings({ runAutomatically: true });
				syncAchievementAutoEnabled(root, true);
				await onSettingsChanged?.();
			})();
		});
		for (const key of ACHIEVEMENT_AUTOMATION_KEYS) root.querySelector(`#ao-ach-auto-${CSS.escape(key)}`)?.addEventListener("change", (event) => {
			const input = event.currentTarget;
			if (!(input instanceof HTMLInputElement)) return;
			saveAutomation(key, input.checked).then(() => onSettingsChanged?.());
		});
	}
	async function saveAutomation(key, isEnabled) {
		await saveAchievementSettings({ automations: { [key]: isEnabled } });
		if (key === "relayPosts" && !isEnabled) await saveAutomationCooldowns({
			relayPostsAbortedAt: "",
			relayPostsAbortReason: ""
		});
	}
	function isFilterMode(value) {
		return typeof value === "string" && FILTER_MODES.has(value);
	}
	function isSettingsRecord(value) {
		return typeof value === "object" && value !== null;
	}
	function filterModeFromSaved(parsed, modeKey, legacyHideKey, fallback) {
		if (isFilterMode(parsed[modeKey])) return parsed[modeKey];
		const legacyHide = parsed[legacyHideKey];
		if (typeof legacyHide === "boolean") return legacyHide ? "hide" : "off";
		return fallback;
	}
	async function getSettings() {
		const savedSettings = await _GM.getValue("filterSettings");
		const settings = { ...defaultSettings };
		if (!savedSettings) return settings;
		try {
			const parsedUnknown = typeof savedSettings === "string" ? JSON.parse(savedSettings) : savedSettings;
			if (!isSettingsRecord(parsedUnknown)) return settings;
			const parsed = parsedUnknown;
			settings.higherTier = filterModeFromSaved(parsed, "higherTier", "hideTierRestricted", defaultSettings.higherTier);
			settings.outOfStock = filterModeFromSaved(parsed, "outOfStock", "hideOutOfStock", defaultSettings.outOfStock);
			settings.claimed = filterModeFromSaved(parsed, "claimed", "hideClaimed", defaultSettings.claimed);
			settings.closedGiveaways = filterModeFromSaved(parsed, "closedGiveaways", "hideClosedGiveaways", defaultSettings.closedGiveaways);
			settings.enteredGiveaways = isFilterMode(parsed.enteredGiveaways) ? parsed.enteredGiveaways : defaultSettings.enteredGiveaways;
			if (typeof parsed.autoSyncTier === "boolean") settings.autoSyncTier = parsed.autoSyncTier;
			if (parsed.userTier !== void 0) {
				const tierValue = Number(parsed.userTier);
				if (!Number.isNaN(tierValue)) settings.userTier = tierValue;
			}
		} catch (error) {
			console.error("Error parsing saved settings:", error);
			return defaultSettings;
		}
		return settings;
	}
	async function saveSettings(settings) {
		const newSettings = {
			...await getSettings(),
			...settings
		};
		await _GM.setValue("filterSettings", JSON.stringify(newSettings));
	}
	function extractTier(text) {
		const match = /Tier\s*(\d+)/i.exec(text);
		return match?.[1] ? Number(match[1]) : void 0;
	}
	function readPageUserTier() {
		return readPageArpTier();
	}
	async function checkAndStoreTier() {
		let userTier = readPageUserTier();
		if (userTier === void 0 && document.readyState !== "complete") {
			await new Promise((resolve) => {
				window.addEventListener("load", () => {
					resolve();
				}, { once: true });
			});
			userTier = readPageUserTier();
		}
		if (userTier === void 0) return;
		await saveSettings({ userTier });
		console.log("Stored user tier:", userTier);
	}
	function isRecord$6(value) {
		return typeof value === "object" && value !== null;
	}
	function resolveAppVersion(override) {
		if (override !== void 0 && override.length > 0) return override;
		try {
			const version = GM_info.script.version;
			if (typeof version === "string" && version.length > 0) return version;
		} catch {}
		return "unknown";
	}
	function changedAtMs(iso) {
		const ms = Date.parse(iso);
		return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
	}
	function cloneSlotCooldown(entry) {
		const next = {
			position: entry.position,
			changedAt: entry.changedAt
		};
		if (entry.artifactInstanceId !== void 0) next.artifactInstanceId = entry.artifactInstanceId;
		if (entry.estimated === true) next.estimated = true;
		return next;
	}
	function pickSlotCooldown(local, imported) {
		if (!local) return imported ? cloneSlotCooldown(imported) : void 0;
		if (!imported) return cloneSlotCooldown(local);
		const isLocalEstimated = local.estimated === true;
		const isImportedEstimated = imported.estimated === true;
		if (!isLocalEstimated && isImportedEstimated) return cloneSlotCooldown(local);
		if (isLocalEstimated && !isImportedEstimated) return cloneSlotCooldown(imported);
		return cloneSlotCooldown(changedAtMs(local.changedAt) <= changedAtMs(imported.changedAt) ? local : imported);
	}
	function mergeSlotCooldowns(local, imported) {
		const result = [];
		for (const position of SLOT_POSITIONS) {
			const picked = pickSlotCooldown(local.find((entry) => entry.position === position), imported.find((entry) => entry.position === position));
			if (picked) result.push(picked);
		}
		return result;
	}
	function laterString(a, b) {
		if (a === void 0 || a.length === 0) return b !== void 0 && b.length > 0 ? b : void 0;
		if (b === void 0 || b.length === 0) return a;
		return a >= b ? a : b;
	}
	function maxFiniteNumber(a, b) {
		if (a === void 0) return b;
		if (b === void 0) return a;
		return Math.max(a, b);
	}
	function firstNonEmptyString(preferred, fallback) {
		if (preferred !== void 0 && preferred.length > 0) return preferred;
		if (fallback !== void 0 && fallback.length > 0) return fallback;
	}
	function galleryIdForWinningDate(options) {
		const { winningDate, localDate, localId, importedDate, importedId } = options;
		if (winningDate !== void 0 && winningDate === localDate && localId !== void 0) return localId;
		if (winningDate !== void 0 && winningDate === importedDate && importedId !== void 0) return importedId;
		return maxFiniteNumber(localId, importedId);
	}
	function mergeCosmeticRotation(next, options) {
		const localDate = options.local[options.dateKey];
		const importedDate = options.imported[options.dateKey];
		const winningDate = laterString(localDate, importedDate);
		if (winningDate !== void 0) next[options.dateKey] = winningDate;
		const galleryId = galleryIdForWinningDate({
			winningDate,
			localDate,
			localId: options.local[options.galleryKey],
			importedDate,
			importedId: options.imported[options.galleryKey]
		});
		if (galleryId !== void 0) next[options.galleryKey] = galleryId;
	}
	function mergeRelayAbortFields(next, local, imported) {
		const abortAt = laterString(local.relayPostsAbortedAt, imported.relayPostsAbortedAt);
		if (abortAt === void 0) return;
		next.relayPostsAbortedAt = abortAt;
		let reason;
		if (abortAt === local.relayPostsAbortedAt && local.relayPostsAbortReason !== void 0) reason = local.relayPostsAbortReason;
		else if (abortAt === imported.relayPostsAbortedAt && imported.relayPostsAbortReason !== void 0) reason = imported.relayPostsAbortReason;
		else reason = local.relayPostsAbortReason ?? imported.relayPostsAbortReason;
		if (reason !== void 0 && reason.length > 0) next.relayPostsAbortReason = reason;
	}
	function assignLaterDates(next, local, imported) {
		for (const key of ACHIEVEMENT_DATE_KEYS) {
			const value = laterString(local[key], imported[key]);
			if (value !== void 0) next[key] = value;
		}
	}
	function assignMaxNumbers(next, local, imported) {
		for (const key of ACHIEVEMENT_MAX_NUMBER_KEYS) {
			const value = maxFiniteNumber(local[key], imported[key]);
			if (value !== void 0) next[key] = value;
		}
	}
	function assignPathUnions(next, local, imported) {
		for (const key of ACHIEVEMENT_PATH_KEYS) {
			const merged = appendVisitedPaths(local[key], imported[key] ?? []);
			if (merged.length > 0) next[key] = merged;
		}
	}
	function mergeAchievementCooldowns(local, imported) {
		const next = {};
		assignLaterDates(next, local, imported);
		assignMaxNumbers(next, local, imported);
		assignPathUnions(next, local, imported);
		mergeCosmeticRotation(next, {
			dateKey: "borderRotatedDate",
			galleryKey: "borderGalleryId",
			local,
			imported
		});
		mergeCosmeticRotation(next, {
			dateKey: "avatarRotatedDate",
			galleryKey: "avatarGalleryId",
			local,
			imported
		});
		const pending = firstNonEmptyString(local.relayPendingDeleteId, imported.relayPendingDeleteId);
		if (pending !== void 0) next.relayPendingDeleteId = pending;
		mergeRelayAbortFields(next, local, imported);
		return next;
	}
	function isSlotCooldownEntry(value) {
		if (!isRecord$6(value)) return false;
		const position = value.position;
		return SLOT_POSITIONS.has(position) && typeof value.changedAt === "string" && value.changedAt.length > 0;
	}
	function slotCooldownsFromUnknown(value) {
		if (!Array.isArray(value)) return [];
		return value.filter((entry) => isSlotCooldownEntry(entry)).map((entry) => cloneSlotCooldown(entry));
	}
	function parseBackupPayload(raw) {
		if (!isRecord$6(raw)) throw new Error("Backup must be a JSON object.");
		const schemaVersion = raw.schemaVersion;
		if (schemaVersion !== 1) throw new Error(`Unsupported backup schemaVersion ${String(schemaVersion)} (expected ${String(1)}).`);
		const valuesRaw = raw.values;
		if (!isRecord$6(valuesRaw)) throw new Error("Backup values must be an object.");
		const values = {};
		for (const key of BACKUP_VALUE_KEYS) if (Object.hasOwn(valuesRaw, key)) values[key] = valuesRaw[key];
		return {
			schemaVersion: 1,
			appVersion: typeof raw.appVersion === "string" && raw.appVersion.length > 0 ? raw.appVersion : "unknown",
			exportedAt: typeof raw.exportedAt === "string" && raw.exportedAt.length > 0 ? raw.exportedAt : new Date().toISOString(),
			values
		};
	}
	async function readUcfFlag(key) {
		const raw = await _GM.getValue(key);
		if (raw === void 0 || raw === "") return;
		if (typeof raw === "boolean") return raw;
		if (raw === "true" || raw === "1") return true;
		if (raw === "false" || raw === "0") return false;
	}
	async function exportBackup(options) {
		const [artifactSettings, achievementSettings, achievementCooldowns, filterSettings, ucfReadingMode, ucfClassicTables] = await Promise.all([
			getArtifactSettings(),
			getAchievementSettings(),
			loadAutomationCooldowns(),
			getSettings(),
			readUcfFlag(UCF_READING_KEY),
			readUcfFlag(UCF_TABLES_KEY)
		]);
		const values = {
			artifactOptimizerSettings: artifactSettings,
			achievementSettings,
			achievementCooldowns,
			filterSettings
		};
		if (ucfReadingMode !== void 0) values.ucfReadingMode = ucfReadingMode;
		if (ucfClassicTables !== void 0) values.ucfClassicTables = ucfClassicTables;
		return {
			schemaVersion: 1,
			appVersion: resolveAppVersion(options?.appVersion),
			exportedAt: (options?.now ?? new Date()).toISOString(),
			values
		};
	}
	function downloadFileName(backup) {
		const day = backup.exportedAt.slice(0, ISO_DATE_PREFIX_LENGTH);
		return day.length === ISO_DATE_PREFIX_LENGTH ? `awa-toolkit-backup-${day}.json` : "awa-toolkit-backup.json";
	}
	function downloadBackupJson(backup) {
		const blob = new Blob([`${JSON.stringify(backup, void 0, JSON_INDENT_SPACES)}\n`], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = downloadFileName(backup);
		document.body.append(anchor);
		anchor.click();
		anchor.remove();
		URL.revokeObjectURL(url);
	}
	async function importArtifactSettings(raw) {
		if (!isRecord$6(raw)) return;
		const local = await getArtifactSettings();
		const importedCooldowns = slotCooldownsFromUnknown(raw.slotCooldowns);
		await saveArtifactSettings({
			...raw,
			slotCooldowns: mergeSlotCooldowns(local.slotCooldowns, importedCooldowns)
		});
	}
	async function importAchievementSettings(raw) {
		if (!isRecord$6(raw)) return;
		const patch = {};
		if (typeof raw.runAutomatically === "boolean") patch.runAutomatically = raw.runAutomatically;
		if (isRecord$6(raw.automations)) patch.automations = raw.automations;
		if (patch.runAutomatically === void 0 && patch.automations === void 0) return;
		await saveAchievementSettings(patch);
	}
	async function importAchievementCooldowns(raw) {
		if (!isRecord$6(raw)) return;
		const merged = mergeAchievementCooldowns(await loadAutomationCooldowns(), raw);
		await _GM.setValue(ACHIEVEMENT_COOLDOWNS_KEY, JSON.stringify(merged));
	}
	async function importFilterSettings(raw) {
		if (!isRecord$6(raw)) return;
		await saveSettings(raw);
	}
	async function importUcfFlag(key, raw) {
		if (typeof raw !== "boolean") return;
		await _GM.setValue(key, raw);
	}
	async function importBackup(payload) {
		const backup = parseBackupPayload(payload);
		const appliedKeys = [];
		const { values } = backup;
		if (values.artifactOptimizerSettings !== void 0) {
			await importArtifactSettings(values.artifactOptimizerSettings);
			appliedKeys.push("artifactOptimizerSettings");
		}
		if (values.achievementSettings !== void 0) {
			await importAchievementSettings(values.achievementSettings);
			appliedKeys.push("achievementSettings");
		}
		if (values.achievementCooldowns !== void 0) {
			await importAchievementCooldowns(values.achievementCooldowns);
			appliedKeys.push("achievementCooldowns");
		}
		if (values.filterSettings !== void 0) {
			await importFilterSettings(values.filterSettings);
			appliedKeys.push("filterSettings");
		}
		if (values.ucfReadingMode !== void 0) {
			await importUcfFlag(UCF_READING_KEY, values.ucfReadingMode);
			appliedKeys.push("ucfReadingMode");
		}
		if (values.ucfClassicTables !== void 0) {
			await importUcfFlag(UCF_TABLES_KEY, values.ucfClassicTables);
			appliedKeys.push("ucfClassicTables");
		}
		return { appliedKeys };
	}
	function hasPendingAsceRefresh() {
		return inflightLookup.promise !== void 0;
	}
	function isRecord$5(value) {
		return typeof value === "object" && value !== null;
	}
	function isAsceCache(value) {
		return isRecord$5(value) && typeof value.at === "string";
	}
	function gmGetJson(url) {
		return new Promise((resolve) => {
			_GM_xmlhttpRequest({
				method: "GET",
				url,
				anonymous: true,
				timeout: FETCH_TIMEOUT_MS,
				onload: (response) => {
					if (response.status < 200 || response.status >= 300) {
						resolve(void 0);
						return;
					}
					try {
						resolve(JSON.parse(response.responseText));
					} catch {
						resolve(void 0);
					}
				},
				onerror: () => {
					resolve(void 0);
				},
				ontimeout: () => {
					resolve(void 0);
				}
			});
		});
	}
	async function loadAsceCache() {
		const raw = await _GM.getValue(ASCE_CACHE_KEY, "");
		if (typeof raw !== "string" || raw.length === 0) return { at: "" };
		try {
			const parsed = JSON.parse(raw);
			return isAsceCache(parsed) ? parsed : { at: "" };
		} catch {
			return { at: "" };
		}
	}
	async function peekAsceLastUpdatedAt() {
		const cache = await loadAsceCache();
		if (cache.error || !cache.feed?.samples.length) return;
		return cache.feed.updatedAt ?? cache.feed.samples.at(-1)?.at;
	}
	async function saveAsceCache(cache) {
		await _GM.setValue(ASCE_CACHE_KEY, JSON.stringify(cache));
	}
	function cacheAgeMs(cache) {
		const at = Date.parse(cache.at);
		return Number.isNaN(at) ? Number.POSITIVE_INFINITY : Date.now() - at;
	}
	function isCacheFresh(cache) {
		if (!cache.at) return false;
		const ttl = cache.error ? ASCE_ERROR_TTL_MS : ASCE_CACHE_TTL_MS;
		return cacheAgeMs(cache) < ttl;
	}
	function isAsceFeedForEvent(feed, eventUrl) {
		const slug = communityEventSlug(eventUrl);
		return slug !== void 0 && slug === feed.game;
	}
	function asceTimestampMs(timestamp) {
		const match = ASCE_TIMESTAMP_RE.exec(timestamp);
		if (!match) return;
		return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]), Number(match[6]));
	}
	function asceSlotMs(timestamp, hour) {
		const match = ASCE_TIMESTAMP_RE.exec(timestamp);
		if (!match || hour < 0 || hour > 23) return;
		const year = Number(match[1]);
		const month = Number(match[2]);
		const day = Number(match[3]);
		return Date.UTC(year, month - 1, day, hour, 0, 0);
	}
	function parseAsceHourPoint(value) {
		if (!isRecord$5(value)) return;
		const hours = value.value;
		const hour = value.hour;
		const timestamp = value.timestamp;
		if (typeof hours !== "number" || typeof hour !== "number" || typeof timestamp !== "string" || !Number.isFinite(hours) || hours < 0) return;
		const scrapedMs = asceTimestampMs(timestamp);
		const slotMs = asceSlotMs(timestamp, hour);
		return scrapedMs === void 0 || slotMs === void 0 ? void 0 : {
			slotMs,
			hours,
			scrapedMs
		};
	}
	function parseAsceHours(raw) {
		if (!Array.isArray(raw)) return { samples: [] };
		const bySlot = new Map();
		let latestScrapedMs = Number.NEGATIVE_INFINITY;
		for (const row of raw) {
			const parsed = parseAsceHourPoint(row);
			if (!parsed) continue;
			bySlot.set(parsed.slotMs, parsed.hours);
			if (parsed.scrapedMs >= latestScrapedMs) latestScrapedMs = parsed.scrapedMs;
		}
		const samples = bySlot.keys().toArray().toSorted((left, right) => left - right).map((slotMs) => ({
			at: new Date(slotMs).toISOString(),
			hours: bySlot.get(slotMs) ?? 0
		}));
		return {
			samples: samples.length > ASCE_SAMPLE_MAX ? samples.slice(-96) : samples,
			...Number.isFinite(latestScrapedMs) && latestScrapedMs > Number.NEGATIVE_INFINITY && { updatedAt: new Date(latestScrapedMs).toISOString() }
		};
	}
	function parseAsceArpReward(message) {
		const arpAt = message.toUpperCase().indexOf(" ARP");
		if (arpAt === -1) return 0;
		const token = message.slice(0, arpAt).trim().split(" ").at(-1);
		const reward = Number(token);
		return Number.isFinite(reward) && reward > 0 ? reward : 0;
	}
	function byHoursAscending(left, right) {
		return left.hours - right.hours;
	}
	function parseAsceGates(rows) {
		if (!Array.isArray(rows)) return [];
		const byHours = new Map();
		for (const row of rows) {
			if (!isRecord$5(row)) continue;
			const hours = row.current_hours;
			if (typeof hours !== "number" || !Number.isFinite(hours) || hours <= 0) continue;
			const label = typeof row.milestone_message === "string" && row.milestone_message.trim().length > 0 ? row.milestone_message.trim() : `${hours.toLocaleString()}h`;
			byHours.set(hours, {
				hours,
				arpReward: parseAsceArpReward(label),
				label,
				unlocked: row.unlocked === true
			});
		}
		return byHours.values().toArray().toSorted(byHoursAscending);
	}
	function parseAsceConfig(raw) {
		if (!isRecord$5(raw)) return {
			gates: [],
			unlockedHours: []
		};
		const game = typeof raw.game === "string" ? raw.game : void 0;
		const goalHours = typeof raw.goal_hours === "number" && Number.isFinite(raw.goal_hours) ? raw.goal_hours : void 0;
		const gates = [...parseAsceGates(raw.milestones), ...parseAsceGates(raw.stretch_goals)];
		const uniqueGates = new Map(gates.map((gate) => [gate.hours, gate])).values().toArray().toSorted(byHoursAscending);
		return {
			...game && { game },
			...goalHours !== void 0 && { goalHours },
			gates: uniqueGates,
			unlockedHours: uniqueGates.filter((gate) => gate.unlocked).map((gate) => gate.hours)
		};
	}
	function requiresAsceGateRefresh(feed) {
		return feed !== void 0 && (feed.gates === void 0 || feed.updatedAt === void 0);
	}
	async function fetchAsceFeed() {
		const [hoursRaw, configRaw] = await Promise.all([gmGetJson(ASCE_HOURS_URL), gmGetJson(ASCE_CONFIG_URL)]);
		const config = parseAsceConfig(configRaw);
		const parsedHours = parseAsceHours(hoursRaw);
		if (!config.game || parsedHours.samples.length === 0) return;
		return {
			game: config.game,
			samples: parsedHours.samples,
			unlockedHours: config.unlockedHours,
			gates: config.gates,
			...config.goalHours !== void 0 && { goalHours: config.goalHours },
			...parsedHours.updatedAt !== void 0 && { updatedAt: parsedHours.updatedAt }
		};
	}
	async function loadAsceCommunityFeed(options = {}) {
		const cache = await loadAsceCache();
		if (!options.force && isCacheFresh(cache) && (cache.error || !requiresAsceGateRefresh(cache.feed))) {
			if (cache.error) return;
			return cache.feed;
		}
		if (inflightLookup.promise !== void 0) return inflightLookup.promise;
		const promise = (async () => {
			const feed = await fetchAsceFeed();
			const at = new Date().toISOString();
			if (!feed) {
				await saveAsceCache({
					at,
					error: true
				});
				return;
			}
			await saveAsceCache({
				at,
				feed
			});
			return feed;
		})();
		inflightLookup.promise = promise;
		try {
			return await promise;
		} finally {
			delete inflightLookup.promise;
		}
	}
	function applyAsceUnlocks(milestones, unlockedHours) {
		if (unlockedHours.length === 0) return milestones;
		const unlocked = new Set(unlockedHours);
		return milestones.map((milestone) => {
			if (milestone.isCommunityUnlocked) return milestone;
			const requiredHours = milestone.communityHoursRequired;
			return requiredHours === void 0 || !unlocked.has(requiredHours) ? milestone : {
				...milestone,
				isCommunityUnlocked: true
			};
		});
	}
	function resolveCommunityHours(scraped, asceHours, goalHours) {
		const liveScraped = scraped !== void 0 && (goalHours !== void 0 && scraped > goalHours || asceHours !== void 0 && scraped > asceHours && asceHours < scraped * .5) ? void 0 : scraped;
		if (liveScraped === void 0) return asceHours;
		return asceHours === void 0 ? liveScraped : Math.max(liveScraped, asceHours);
	}
	function withLiveHoursSample(samples, event) {
		if (event.communityHours === void 0) return samples;
		const last = samples.at(-1);
		if (!last || event.communityHours <= last.hours) return samples;
		return [...samples, {
			at: event.scrapedAt,
			hours: event.communityHours
		}];
	}
	function applyAsceFeedToEvent(event, feed) {
		if (!event.isLive || !isAsceFeedForEvent(feed, event.url)) return;
		const lastAsceHours = feed.samples.at(-1)?.hours;
		const communityHours = resolveCommunityHours(event.communityHours, lastAsceHours, feed.goalHours ?? event.communityHoursCap);
		const samples = withLiveHoursSample(feed.samples, {
			...event,
			...communityHours !== void 0 && { communityHours }
		});
		if (samples.length === 0) return;
		const feedHours = new Set((feed.gates ?? []).map((gate) => gate.hours));
		const milestones = applySequentialCommunityAwards(applyCommunityHoursUnlocks(upsertCommunityEventMilestoneGates(applyAsceUnlocks(feedHours.size === 0 ? event.milestones : event.milestones.filter((milestone) => {
			const required = milestone.communityHoursRequired;
			return required === void 0 || feedHours.has(required);
		}), feed.unlockedHours), feed.gates ?? []), communityHours));
		const next = {
			...event,
			milestones,
			pendingArp: computePendingCommunityEventArp(event.personalHours, milestones, communityHours),
			communityHoursSamples: samples,
			communityHoursSource: "asce"
		};
		if (communityHours !== void 0) next.communityHours = communityHours;
		if (feed.goalHours !== void 0) next.communityHoursCap = feed.goalHours;
		return next;
	}
	function asceEventSignature(event) {
		const last = event.communityHoursSamples?.at(-1);
		const waitingHours = event.milestones.filter((milestone) => !milestone.isAwarded && milestone.arpReward > 0).map((milestone) => milestone.communityHoursRequired ?? 0).join(",");
		return [
			event.communityHours ?? "",
			event.pendingArp,
			event.milestones.length,
			waitingHours,
			event.communityHoursSamples?.length ?? 0,
			last?.hours ?? "",
			last?.at ?? ""
		].join("|");
	}
	function applyFeedIfLive(state, feed) {
		const event = state.communityEvent;
		if (!event?.isLive) return;
		const next = applyAsceFeedToEvent(event, feed);
		if (!next) return;
		state.communityEvent = state.arpLog ? reconcileCommunityEventWithArpLog(next, state.arpLog) : next;
	}
	async function applyAsceCommunityHours(state) {
		const event = state.communityEvent;
		if (!event?.isLive) return;
		const cache = await loadAsceCache();
		const isFeedForEvent = cache.feed !== void 0 && isAsceFeedForEvent(cache.feed, event.url);
		if (isFeedForEvent && !cache.error && cache.feed) applyFeedIfLive(state, cache.feed);
		const isFeedMismatch = cache.feed !== void 0 && !isFeedForEvent;
		if (isFeedMismatch || !isCacheFresh(cache)) {
			loadAsceCommunityFeed({ force: isFeedMismatch });
			return;
		}
		if (cache.error || !requiresAsceGateRefresh(cache.feed)) return;
		const feed = await loadAsceCommunityFeed({ force: true });
		if (feed) applyFeedIfLive(state, feed);
	}
	async function didRefreshAsceCommunityHours(state, options = {}) {
		const event = state.communityEvent;
		if (!event?.isLive) return false;
		const before = asceEventSignature(event);
		const cache = await loadAsceCache();
		const isFeedMismatch = cache.feed !== void 0 && !isAsceFeedForEvent(cache.feed, event.url);
		const feed = await loadAsceCommunityFeed({ force: options.force === true || isFeedMismatch });
		if (!feed) return false;
		applyFeedIfLive(state, feed);
		const next = state.communityEvent;
		return next !== void 0 && asceEventSignature(next) !== before;
	}
	function isArtifactSnapshot(value) {
		if (typeof value !== "object" || !value) return false;
		const v = value;
		return Array.isArray(v.artifacts) && typeof v.fragments === "number";
	}
	async function loadSnapshot() {
		const raw = await _GM.getValue(SNAPSHOT_KEY);
		if (!raw) return;
		try {
			const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
			return isArtifactSnapshot(parsed) ? parsed : void 0;
		} catch {
			return;
		}
	}
	async function saveSnapshot(snapshot) {
		await _GM.setValue(SNAPSHOT_KEY, JSON.stringify(snapshot));
	}
	async function applySnapshotUpgrade(instanceId) {
		const snapshot = await loadSnapshot();
		if (!snapshot) return;
		const current = snapshot.artifacts.find((artifact) => artifact.instanceId === instanceId);
		if (!current || current.tier >= ArtifactTier.Interstellar) return snapshot;
		const toTier = artifactTierAt(current.tier + 1);
		if (toTier === void 0) return snapshot;
		const family = getArtifactById(current.familyId);
		const cost = current.upgradeCost ?? fragmentCostToUpgradeFrom(current.tier) ?? 0;
		const upgraded = {
			...current,
			tier: toTier,
			displayName: family ? displayNameFor(family, toTier) : current.displayName,
			maxLevel: toTier === ArtifactTier.Interstellar
		};
		const nextCost = fragmentCostToUpgradeFrom(toTier);
		if (nextCost === void 0) delete upgraded.upgradeCost;
		else upgraded.upgradeCost = nextCost;
		const next = {
			...snapshot,
			scrapedAt: new Date().toISOString(),
			fragments: Math.max(0, snapshot.fragments - cost),
			artifacts: snapshot.artifacts.map((artifact) => artifact.instanceId === instanceId ? upgraded : artifact)
		};
		await saveSnapshot(next);
		return next;
	}
	function readFragmentBalance(document_) {
		const fromPage = readPageFragmentBalance(document_);
		if (fromPage !== void 0) return fromPage;
		const text = documentBody(document_)?.textContent ?? "";
		const match = /Fragments:\s*([\d,]+)/i.exec(text);
		return match?.[1] ? Number(match[1].replaceAll(",", "")) : 0;
	}
	function readUsernameFrom(document_, pathHint) {
		const pathMatch = /\/member\/([^/]+)\/artifacts/.exec(pathHint ?? location.pathname);
		if (pathMatch?.[1]) return pathMatch[1];
		const link = document_.querySelector("a[href*=\"/member/\"][href$=\"/artifacts\"]");
		return (link ? /\/member\/([^/]+)\/artifacts/.exec(link.getAttribute("href") ?? "") : void 0)?.[1];
	}
	function readUsername() {
		return readPageUsername() ?? readUsernameFrom(document);
	}
	function resolveShowroomUrl(username) {
		const name = readUsername() ?? username;
		if (name) return `/member/${encodeURIComponent(name)}/artifacts`;
		return firstNonEmpty(document.querySelector("a[href*=\"/member/\"][href$=\"/artifacts\"]")?.pathname, USER_ARTIFACTS_ROOM_PATH);
	}
	function parseEquippedPosition(card) {
		const unequip = card.parentElement?.querySelector("button[onclick*=\"unequipArtifact\"]");
		if (!unequip) return;
		const match = /unequipArtifact\s*\(\s*\d+\s*,\s*([123])\s*\)/.exec(unequip.getAttribute("onclick") ?? "");
		return match?.[1] ? Number(match[1]) : void 0;
	}
	function normalizeName(value) {
		return value.replaceAll(/\s+/g, " ").trim().toLowerCase();
	}
	function isShowcaseSlotLocked(slot) {
		return !slot.querySelector(":scope i.fa-lock-open, :scope i.fa-unlock") && Boolean(slot.querySelector(":scope i.fa-lock"));
	}
	function scrapeShowcaseSlots(document_) {
		const root = document_.querySelector(".slots");
		const slots = root ? [...root.querySelectorAll(":scope > .slot")] : [...document_.querySelectorAll(".slot")];
		const result = [];
		let position = 1;
		for (const slot of slots) {
			if (position > 3) break;
			const displayName = ((slot.querySelector(":scope .slot-front img") ?? slot.querySelector(":scope img"))?.alt ?? "").trim();
			if (!displayName || /^artifact$/i.test(displayName)) {
				position = position + 1;
				continue;
			}
			result.push({
				position,
				displayName,
				isLocked: isShowcaseSlotLocked(slot)
			});
			position = position + 1;
		}
		return result;
	}
	function applyShowcaseEquips(artifacts, showcase) {
		const slotLocks = {
			1: false,
			2: false,
			3: false
		};
		for (const slot of showcase) {
			slotLocks[slot.position] = slot.isLocked;
			const match = artifacts.find((artifact) => normalizeName(artifact.displayName) === normalizeName(slot.displayName));
			if (!match) continue;
			match.equippedPosition = slot.position;
			match.slotLocked = slot.isLocked;
		}
		return slotLocks;
	}
	function parseFooterTier(card) {
		const tip = card.querySelector("img[data-original-title]")?.dataset.originalTitle ?? "";
		const tierLabel = /(Weapon|Clothing|Power|Language|Precious Gems|Tech|Knowledge|Social|Architecture)\s*-\s*(Rust|Bronze|Silver|Gold|Platinum|Interstellar)/i.exec(tip)?.[2]?.toLowerCase();
		if (!tierLabel) return;
		return {
			rust: ArtifactTier.Rust,
			bronze: ArtifactTier.Bronze,
			silver: ArtifactTier.Silver,
			gold: ArtifactTier.Gold,
			platinum: ArtifactTier.Platinum,
			interstellar: ArtifactTier.Interstellar
		}[tierLabel];
	}
	function scrapeShowroomFromDocument(document_, pathHint) {
		const cards = document_.querySelectorAll("a.artifact-list-item.change-artifact-modal");
		const artifacts = [];
		for (const card of cards) {
			const instanceId = Number(card.dataset.id);
			if (Number.isNaN(instanceId)) continue;
			const displayName = (card.dataset.title ?? "").trim();
			if (!displayName) continue;
			const resolved = resolveArtifactByDisplayName(displayName);
			const footerTier = parseFooterTier(card);
			const tier = resolved?.tier ?? footerTier;
			if (tier === void 0 || !resolved) {
				console.warn("[Artifact Optimizer] Unrecognized artifact:", displayName);
				continue;
			}
			const upgradeCostRaw = card.dataset.upgradeCost;
			const parsedUpgradeCost = upgradeCostRaw === void 0 || upgradeCostRaw === "" ? void 0 : Number(upgradeCostRaw);
			const upgradeCost = parsedUpgradeCost === void 0 || Number.isNaN(parsedUpgradeCost) ? void 0 : parsedUpgradeCost;
			const isMaxLevel = card.dataset.maxLevel === "true" || card.dataset.maxLevel === "1" || upgradeCost === 0;
			const owned = {
				instanceId,
				familyId: resolved.definition.id,
				displayName,
				tier,
				category: resolved.definition.category,
				maxLevel: isMaxLevel,
				perkDescription: card.dataset.descriptionPerk ?? ""
			};
			if (upgradeCost !== void 0) owned.upgradeCost = upgradeCost;
			const equippedPosition = parseEquippedPosition(card);
			if (equippedPosition !== void 0) owned.equippedPosition = equippedPosition;
			artifacts.push(owned);
		}
		const slotLocks = applyShowcaseEquips(artifacts, scrapeShowcaseSlots(document_));
		return {
			scrapedAt: new Date().toISOString(),
			username: readUsernameFrom(document_, pathHint),
			fragments: readFragmentBalance(document_),
			artifacts,
			slotLocks
		};
	}
	function scrapeShowroom() {
		return scrapeShowroomFromDocument(document, location.pathname);
	}
	function isShowroomDocumentReady(document_) {
		return Boolean(document_.querySelector("a.artifact-list-item.change-artifact-modal, #weapon-section"));
	}
	async function waitForShowroomDocument(timeoutMs = 12e3) {
		if (isShowroomDocumentReady(document)) return;
		await new Promise((resolve) => {
			let isSettled = false;
			const observer = new MutationObserver(() => {
				if (isShowroomDocumentReady(document)) finish();
			});
			const timer = setTimeout(finish, timeoutMs);
			function finish() {
				if (isSettled) return;
				isSettled = true;
				observer.disconnect();
				clearTimeout(timer);
				resolve();
			}
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		});
	}
	async function scrapeAndPersist() {
		if (!isShowroomDocumentReady(document)) await waitForShowroomDocument();
		if (!isShowroomDocumentReady(document)) {
			const existing = await loadSnapshot();
			if (existing) return existing;
		}
		const snapshot = scrapeShowroom();
		if (snapshot.artifacts.length === 0) {
			const existing = await loadSnapshot();
			if (existing && existing.artifacts.length > 0) return existing;
		}
		await saveSnapshot(snapshot);
		await syncSlotLocksFromScrape(snapshot.slotLocks ?? {});
		return snapshot;
	}
	function isArtifactsShowroomPage() {
		const pathname = location.pathname;
		return /\/member\/[^/]+\/artifacts\/?$/.test(pathname) || /\/user-artifacts-room\/?$/.test(pathname);
	}
	function hasCategoryKnownUnearned(snapshot, category) {
		return ACHIEVEMENTS.some((achievement) => achievement.category === category && snapshot.items[achievement.id]?.isEarned === false);
	}
	function unearnedTwitchAchievementGroups(snapshot) {
		const groups = new Set();
		if (!snapshot) return groups;
		for (const [category, group] of Object.entries(CATEGORY_TO_GROUP)) if (hasCategoryKnownUnearned(snapshot, category)) groups.add(group);
		return groups;
	}
	function isRecord$4(value) {
		return typeof value === "object" && value !== null;
	}
	function gmRequest(options) {
		return new Promise((resolve, reject) => {
			_GM_xmlhttpRequest({
				method: options.method,
				url: options.url,
				...options.headers && { headers: options.headers },
				...options.data !== void 0 && { data: options.data },
				timeout: TWITCH_FETCH_TIMEOUT_MS,
				onload: (response) => {
					resolve({
						status: response.status,
						responseText: response.responseText
					});
				},
				onerror: () => {
					reject(new Error(`Network error for ${options.url}`));
				},
				ontimeout: () => {
					reject(new Error(`Timeout for ${options.url}`));
				}
			});
		});
	}
	async function gmRequestJson(options) {
		const response = await gmRequest(options);
		let json;
		try {
			json = response.responseText ? JSON.parse(response.responseText) : void 0;
		} catch {
			json = void 0;
		}
		return {
			status: response.status,
			json,
			responseText: response.responseText
		};
	}
	function formBody(fields) {
		return Object.entries(fields).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join("&");
	}
	async function twitchIdPost(path, fields) {
		return gmRequestJson({
			method: "POST",
			url: `${TWITCH_ID_BASE}${path}`,
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			data: formBody(fields)
		});
	}
	async function helixGet(pathWithQuery, accessToken) {
		return gmRequestJson({
			method: "GET",
			url: `${TWITCH_API_BASE}${pathWithQuery}`,
			headers: {
				"Client-Id": TWITCH_CLIENT_ID,
				Authorization: `Bearer ${accessToken}`
			}
		});
	}
	async function helixGetData(pathWithQuery, accessToken) {
		const response = await helixGet(pathWithQuery, accessToken);
		if (response.status === 401) throw new HelixHttpError("Unauthorized", response.status, response.responseText);
		if (response.status < 200 || response.status >= 300) throw new HelixHttpError(`Helix ${response.status}`, response.status, response.responseText);
		if (!isRecord$4(response.json) || !Array.isArray(response.json.data)) throw new HelixHttpError("Unexpected Helix payload", response.status, response.responseText);
		const pagination = isRecord$4(response.json.pagination) ? response.json.pagination : void 0;
		const cursor = pagination && typeof pagination.cursor === "string" ? pagination.cursor : void 0;
		return {
			data: response.json.data,
			...cursor !== void 0 && { pagination: { cursor } }
		};
	}
	function isRecord$3(value) {
		return typeof value === "object" && value !== null;
	}
	function isTwitchAuthSession(value) {
		if (!isRecord$3(value)) return false;
		return typeof value.accessToken === "string" && typeof value.refreshToken === "string" && typeof value.expiresAt === "number" && typeof value.userId === "string" && typeof value.login === "string";
	}
	function parseTokenResponse(json) {
		if (!isRecord$3(json)) return;
		const accessToken = json.access_token;
		const refreshToken = json.refresh_token;
		const expiresIn = json.expires_in;
		if (typeof accessToken !== "string" || typeof refreshToken !== "string" || typeof expiresIn !== "number") return;
		return {
			accessToken,
			refreshToken,
			expiresIn
		};
	}
	function scopesParameter() {
		return TWITCH_SCOPES.join(" ");
	}
	async function loadTwitchAuthSession() {
		const raw = await _GM.getValue(AUTH_KEY, "");
		if (typeof raw !== "string" || raw.length === 0) return;
		try {
			const parsed = JSON.parse(raw);
			return isTwitchAuthSession(parsed) ? parsed : void 0;
		} catch {
			return;
		}
	}
	async function saveTwitchAuthSession(session) {
		await _GM.setValue(AUTH_KEY, JSON.stringify(session));
	}
	async function clearTwitchAuthSession() {
		await _GM.setValue(AUTH_KEY, "");
	}
	async function getTwitchAuthStatus() {
		const session = await loadTwitchAuthSession();
		if (!session) return { connected: false };
		return {
			connected: true,
			login: session.login
		};
	}
	async function fetchHelixUser(accessToken) {
		const user = (await helixGetData("/users", accessToken)).data[0];
		if (!user?.id || !user.login) throw new Error("Twitch /users returned no profile");
		return {
			id: user.id,
			login: user.login.toLowerCase()
		};
	}
	async function persistTokenResponse(token) {
		const user = await fetchHelixUser(token.accessToken);
		const session = {
			accessToken: token.accessToken,
			refreshToken: token.refreshToken,
			expiresAt: Date.now() + token.expiresIn * 1e3,
			userId: user.id,
			login: user.login
		};
		await saveTwitchAuthSession(session);
		return session;
	}
	async function refreshAccessToken(refreshToken) {
		const response = await twitchIdPost("/oauth2/token", {
			client_id: TWITCH_CLIENT_ID,
			grant_type: "refresh_token",
			refresh_token: refreshToken
		});
		const token = parseTokenResponse(response.json);
		if (!token || response.status < 200 || response.status >= 300) {
			await clearTwitchAuthSession();
			throw new HelixHttpError("Twitch token refresh failed", response.status, response.responseText);
		}
		return persistTokenResponse(token);
	}
	async function getValidAccessToken() {
		const session = await loadTwitchAuthSession();
		if (!session) return;
		if (session.expiresAt - REFRESH_SKEW_MS > Date.now()) return session.accessToken;
		try {
			return (await refreshAccessToken(session.refreshToken)).accessToken;
		} catch (error) {
			console.warn("[AWA Toolkit] Twitch token refresh failed", error);
			return;
		}
	}
	async function getValidTwitchSession() {
		if (!await getValidAccessToken()) return;
		return loadTwitchAuthSession();
	}
	async function startTwitchDeviceCode() {
		const response = await twitchIdPost("/oauth2/device", {
			client_id: TWITCH_CLIENT_ID,
			scopes: scopesParameter()
		});
		if (!isRecord$3(response.json)) throw new HelixHttpError("Device code start failed", response.status, response.responseText);
		const deviceCode = response.json.device_code;
		const userCode = response.json.user_code;
		const verificationUri = response.json.verification_uri;
		const expiresIn = response.json.expires_in;
		if (typeof deviceCode !== "string" || typeof userCode !== "string" || typeof verificationUri !== "string" || typeof expiresIn !== "number") throw new HelixHttpError("Device code payload incomplete", response.status, response.responseText);
		const interval = response.json.interval;
		return {
			deviceCode,
			userCode,
			verificationUri,
			expiresIn,
			interval: typeof interval === "number" && interval > 0 ? interval : 5
		};
	}
	function sleep(ms) {
		return new Promise((resolve) => {
			setTimeout(resolve, ms);
		});
	}
	function devicePollMessage(json) {
		if (!isRecord$3(json)) return;
		return typeof json.message === "string" ? json.message : void 0;
	}
	async function pollTwitchDeviceToken(device, options = {}) {
		const deadline = Date.now() + device.expiresIn * 1e3;
		let intervalMs = Math.max(device.interval, 1) * 1e3;
		while (Date.now() < deadline) {
			if (options.signal?.aborted) throw new Error("Twitch connect cancelled");
			await sleep(intervalMs);
			if (options.signal?.aborted) throw new Error("Twitch connect cancelled");
			const response = await twitchIdPost("/oauth2/token", {
				client_id: TWITCH_CLIENT_ID,
				scopes: scopesParameter(),
				device_code: device.deviceCode,
				grant_type: "urn:ietf:params:oauth:grant-type:device_code"
			});
			const token = parseTokenResponse(response.json);
			if (token) return persistTokenResponse(token);
			const message = devicePollMessage(response.json)?.toLowerCase() ?? "";
			if (message.includes("authorization_pending")) continue;
			if (message.includes("slow_down")) {
				intervalMs += 1e3;
				continue;
			}
			if (message.includes("expired") || message.includes("access_denied") || message.includes("invalid")) throw new HelixHttpError(message || "Twitch device auth failed", response.status, response.responseText);
		}
		throw new Error("Twitch connect timed out");
	}
	function isRecord$2(value) {
		return typeof value === "object" && value !== null;
	}
	function isFollowsCache(value) {
		if (!isRecord$2(value)) return false;
		return typeof value.at === "number" && typeof value.userId === "string" && Array.isArray(value.logins) && value.logins.every((login) => typeof login === "string");
	}
	async function loadFollowsCache() {
		const raw = await _GM.getValue(FOLLOWS_CACHE_KEY, "");
		if (typeof raw !== "string" || raw.length === 0) return;
		try {
			const parsed = JSON.parse(raw);
			return isFollowsCache(parsed) ? parsed : void 0;
		} catch {
			return;
		}
	}
	async function saveFollowsCache(cache) {
		await _GM.setValue(FOLLOWS_CACHE_KEY, JSON.stringify(cache));
	}
	async function clearTwitchFollowsCache() {
		await _GM.setValue(FOLLOWS_CACHE_KEY, "");
	}
	async function fetchAllFollowedLogins(accessToken, userId) {
		const logins = [];
		const seen = new Set();
		let cursor;
		for (;;) {
			const parameters = new URLSearchParams({
				user_id: userId,
				first: "100"
			});
			if (cursor) parameters.set("after", cursor);
			const response = await helixGetData(`/channels/followed?${parameters.toString()}`, accessToken);
			for (const channel of response.data) {
				const login = channel.broadcaster_login.toLowerCase();
				if (!login || seen.has(login)) continue;
				seen.add(login);
				logins.push(login);
			}
			const next = response.pagination?.cursor;
			if (!next || response.data.length === 0) break;
			cursor = next;
		}
		return logins;
	}
	async function getFollowedTwitchLogins() {
		const session = await getValidTwitchSession();
		if (!session) return new Set();
		const cached = await loadFollowsCache();
		if (cached?.userId === session.userId && Date.now() - cached.at < FOLLOWS_TTL_MS) return new Set(cached.logins);
		try {
			const logins = await fetchAllFollowedLogins(session.accessToken, session.userId);
			await saveFollowsCache({
				at: Date.now(),
				userId: session.userId,
				logins
			});
			return new Set(logins);
		} catch (error) {
			console.warn("[AWA Toolkit] Helix followed channels failed", error);
			if (cached?.userId === session.userId) return new Set(cached.logins);
			return new Set();
		}
	}
	async function refreshFollowedTwitchLoginsIfOlderThan(minAgeMs = TWITCH_MANUAL_REFRESH_MIN_AGE_MS) {
		const session = await getValidTwitchSession();
		if (!session) return "disconnected";
		const cached = await loadFollowsCache();
		if (cached?.userId === session.userId && Date.now() - cached.at < minAgeMs) return "fresh";
		try {
			const logins = await fetchAllFollowedLogins(session.accessToken, session.userId);
			await saveFollowsCache({
				at: Date.now(),
				userId: session.userId,
				logins
			});
			return "refreshed";
		} catch (error) {
			console.warn("[AWA Toolkit] Helix followed channels refresh failed", error);
			return cached?.userId === session.userId ? "fresh" : "disconnected";
		}
	}
	function isRecord$1(value) {
		return typeof value === "object" && value !== null;
	}
	function normalizeStreamCacheEntry(value) {
		if (!isRecord$1(value) || typeof value.title !== "string" || typeof value.at !== "number") return;
		return {
			title: value.title,
			game: typeof value.game === "string" ? value.game : "",
			at: value.at
		};
	}
	function isPersistedStreamCache(value) {
		if (!isRecord$1(value) || value.version !== 3 || !isRecord$1(value.entries)) return false;
		return Object.values(value.entries).every((entry) => normalizeStreamCacheEntry(entry) !== void 0);
	}
	function hasLivePayload(entry) {
		return Boolean(entry.title.trim() || entry.game.trim());
	}
	function isEntryFresh(entry, now = Date.now()) {
		return hasLivePayload(entry) && now - entry.at < TITLE_CACHE_TTL_MS;
	}
	function loadEntriesFromUnknown(parsed) {
		if (!isPersistedStreamCache(parsed)) return new Map();
		const entries = new Map();
		for (const [login, raw] of Object.entries(parsed.entries)) {
			const entry = normalizeStreamCacheEntry(raw);
			if (!entry || !isEntryFresh(entry)) continue;
			entries.set(login, entry);
		}
		return entries;
	}
	async function hydrateTitleCacheFromGm() {
		if (titleCache.hydrated) return;
		titleCache.hydrated = true;
		const raw = await _GM.getValue(TITLE_CACHE_KEY, "");
		if (typeof raw !== "string" || raw.length === 0) return;
		try {
			titleCache.entries = loadEntriesFromUnknown(JSON.parse(raw));
		} catch {}
	}
	function schedulePersistTitleCache() {
		if (titleCache.persistTimer !== void 0) clearTimeout(titleCache.persistTimer);
		titleCache.persistTimer = setTimeout(() => {
			titleCache.persistTimer = void 0;
			const payload = {
				version: 3,
				entries: Object.fromEntries(titleCache.entries)
			};
			_GM.setValue(TITLE_CACHE_KEY, JSON.stringify(payload));
		}, 250);
	}
	function normalizeLogins$1(logins) {
		return [...new Set(logins.map((login) => login.trim().toLowerCase()).filter(Boolean))];
	}
	function infoFromCache(logins) {
		const info = new Map();
		for (const login of logins) {
			const entry = titleCache.entries.get(login);
			if (!entry || !hasLivePayload(entry)) continue;
			info.set(login, {
				title: entry.title,
				game: entry.game
			});
		}
		return info;
	}
	function loginsNeedingFetch(logins) {
		const now = Date.now();
		return logins.filter((login) => {
			const entry = titleCache.entries.get(login);
			if (!entry || !hasLivePayload(entry)) {
				if (entry && !hasLivePayload(entry)) titleCache.entries.delete(login);
				return true;
			}
			return !isEntryFresh(entry, now);
		});
	}
	function setStreamEntry(login, title, game, at = Date.now()) {
		titleCache.entries.set(login, {
			title,
			game,
			at
		});
	}
	async function fillMissingFromChannels(accessToken, logins, at) {
		if (logins.length === 0) return;
		const users = await helixGetData(`/users?${logins.map((login) => `login=${encodeURIComponent(login)}`).join("&")}`, accessToken);
		const idByLogin = new Map();
		for (const user of users.data) {
			const login = user.login.toLowerCase();
			if (!login || !user.id) continue;
			idByLogin.set(login, user.id);
		}
		const ids = idByLogin.values().toArray();
		if (ids.length === 0) return;
		const channels = await helixGetData(`/channels?${ids.map((id) => `broadcaster_id=${encodeURIComponent(id)}`).join("&")}`, accessToken);
		for (const channel of channels.data) {
			const login = channel.broadcaster_login.toLowerCase();
			if (!login) continue;
			const title = channel.title.trim();
			const game = channel.game_name.trim();
			if (!title && !game) continue;
			setStreamEntry(login, title, game, at);
		}
	}
	async function fetchAndCacheTitleBatch(accessToken, batch) {
		if (batch.length === 0) return;
		const response = await helixGetData(`/streams?${batch.map((login) => `user_login=${encodeURIComponent(login)}`).join("&")}`, accessToken);
		const now = Date.now();
		const found = new Set();
		for (const stream of response.data) {
			const login = stream.user_login.toLowerCase();
			if (!login) continue;
			const title = stream.title.trim();
			const game = (stream.game_name ?? "").trim();
			if (!title && !game) continue;
			setStreamEntry(login, title, game, now);
			found.add(login);
		}
		const missing = batch.filter((login) => !found.has(login));
		if (missing.length > 0) await fillMissingFromChannels(accessToken, missing, now);
		for (const login of missing) if (!titleCache.entries.has(login)) titleCache.entries.delete(login);
	}
	async function refreshTitleCache(accessToken, logins) {
		const batches = [];
		for (let offset = 0; offset < logins.length; offset += BATCH_SIZE) batches.push(logins.slice(offset, offset + BATCH_SIZE));
		await Promise.all(batches.map((batch) => fetchAndCacheTitleBatch(accessToken, batch)));
		schedulePersistTitleCache();
	}
	async function fetchTwitchStreamTitles(logins) {
		const unique = normalizeLogins$1(logins);
		if (unique.length === 0) return new Map();
		await hydrateTitleCacheFromGm();
		const accessToken = await getValidAccessToken();
		if (!accessToken) return infoFromCache(unique);
		try {
			const stale = loginsNeedingFetch(unique);
			if (stale.length > 0) {
				const key = stale.toSorted((a, b) => a.localeCompare(b)).join(",");
				if (titleCache.inFlight !== void 0 && titleCache.inFlightKey === key) await titleCache.inFlight;
				else {
					const pending = refreshTitleCache(accessToken, stale);
					titleCache.inFlight = pending;
					titleCache.inFlightKey = key;
					try {
						await pending;
					} finally {
						if (titleCache.inFlight === pending) {
							titleCache.inFlight = void 0;
							titleCache.inFlightKey = "";
						}
					}
				}
			}
		} catch (error) {
			console.warn("[AWA Toolkit] Helix stream titles failed", error);
		}
		return infoFromCache(unique);
	}
	function mergeStreamTitles(streams, titles) {
		return streams.map((stream) => {
			const title = titles.get(stream.login)?.title;
			if (title === void 0 || title === "" || title === stream.title) return stream;
			return {
				...stream,
				title
			};
		});
	}
	async function refreshTwitchStreamTitlesIfOlderThan(logins, minAgeMs = TWITCH_MANUAL_REFRESH_MIN_AGE_MS) {
		const unique = normalizeLogins$1(logins);
		await hydrateTitleCacheFromGm();
		const accessToken = await getValidAccessToken();
		if (!accessToken) return "disconnected";
		const now = Date.now();
		if (unique.length === 0) {
			let didClear = false;
			for (const [login, entry] of titleCache.entries) {
				if (now - entry.at < minAgeMs) continue;
				titleCache.entries.delete(login);
				didClear = true;
			}
			if (didClear) {
				schedulePersistTitleCache();
				return "refreshed";
			}
			return "fresh";
		}
		const stale = unique.filter((login) => {
			const entry = titleCache.entries.get(login);
			return !entry || now - entry.at >= minAgeMs;
		});
		if (stale.length === 0) return "fresh";
		try {
			await refreshTitleCache(accessToken, stale);
			return "refreshed";
		} catch (error) {
			console.warn("[AWA Toolkit] Helix stream titles refresh failed", error);
			return "fresh";
		}
	}
	function twitchLoginFromHref(href) {
		try {
			const url = new URL(href, location.origin);
			if (!TWITCH_HOST$1.test(url.hostname)) return;
			const login = url.pathname.replace(/^\//, "").split("/", 1)[0];
			return login ? login.toLowerCase() : void 0;
		} catch {
			return;
		}
	}
	function headingGroup(text) {
		const label = text.replaceAll(/\s+/g, " ").trim();
		if (/^featured\b/i.test(label) || /^arena streamers\b/i.test(label)) return "featured";
		if (/^hive\b/i.test(label)) return "hive";
		if (/^nexus\b/i.test(label)) return "nexus";
		return /^partners?\b/i.test(label) ? "partner" : void 0;
	}
	function twitchWatchUrl(href, login) {
		try {
			const url = new URL(href, location.origin);
			if (TWITCH_HOST$1.test(url.hostname)) return url.href;
		} catch {}
		return `https://www.twitch.tv/${login}`;
	}
	function streamFromRow(row, group) {
		const link = row.querySelector("a[href*=\"twitch.tv\"]");
		const href = link?.getAttribute("href") ?? "";
		const login = twitchLoginFromHref(href);
		if (!login) return;
		const details = row.querySelector(".quest-list__quest-details");
		const nameText = [...details?.children ?? []].find((child) => !child.classList.contains("small"))?.textContent ?? row.querySelector("img")?.getAttribute("alt") ?? link?.textContent;
		const title = details?.querySelector(".small")?.textContent.replaceAll(/\s+/g, " ").trim() ?? "";
		const displayName = nameText?.replaceAll(/\s+/g, " ").trim() ?? login;
		const resolvedGroup = group === "partner" && (row.classList.contains("speed-boost") || row.querySelector(".featured") !== null) ? "featured" : group;
		return {
			login,
			displayName,
			title,
			url: twitchWatchUrl(href, login),
			group: resolvedGroup
		};
	}
	function scrapeLiveTwitchStreams(document_) {
		const card = findActivityCard(document_, /^Watch Twitch$/i);
		if (!card) return [];
		const body = card.querySelector(".user-profile__card-body") ?? card;
		const streams = [];
		const seen = new Set();
		let group = "partner";
		for (const node of body.querySelectorAll(".card-table-heading, .card-table-row")) {
			if (node.classList.contains("card-table-heading")) {
				group = headingGroup(node.textContent) ?? group;
				continue;
			}
			const stream = streamFromRow(node, group);
			if (!stream || seen.has(stream.login)) continue;
			seen.add(stream.login);
			streams.push(stream);
		}
		return streams;
	}
	function pickRandom(items) {
		if (items.length === 0) return;
		const bytes = new Uint32Array(1);
		crypto.getRandomValues(bytes);
		return items[(bytes[0] ?? 0) % items.length];
	}
	function isDoubleArp(stream) {
		return DOUBLE_ARP_GROUPS.has(stream.group);
	}
	function isLoginMatch(stream, login) {
		return stream.login === login || stream.displayName.replaceAll(/\s+/g, "").toLowerCase() === login;
	}
	function isBlockedStream(stream, blockedLogins) {
		return blockedLogins.some((login) => isLoginMatch(stream, login));
	}
	function isUnearnedAchievementGroup(group, unearnedGroups) {
		return (group === "hive" || group === "nexus") && unearnedGroups.has(group);
	}
	function preferredListIndex(stream, preferredLogins) {
		return preferredLogins.findIndex((login) => isLoginMatch(stream, login));
	}
	function doesStreamMatchRule(rule, stream, preferredLogins, followedLogins, titleMatches) {
		if (rule === "preferred") return preferredListIndex(stream, preferredLogins) !== -1;
		if (rule === "followed") return followedLogins.has(stream.login);
		if (rule === "doubleArpTitle") return Boolean(titleMatches?.(stream) && DOUBLE_ARP_GROUPS.has(stream.group));
		if (rule === "doubleArp") return DOUBLE_ARP_GROUPS.has(stream.group);
		return Boolean(titleMatches?.(stream));
	}
	function softRuleTiebreakOrder(stream, preferredLogins, followedLogins, titleMatches, unearnedAchievementGroups, options) {
		const isUnearnedPreferred = options.doesScoreUnearned && isUnearnedAchievementGroup(stream.group, unearnedAchievementGroups);
		const doesMatchTitle = Boolean(titleMatches?.(stream));
		const preferredIndex = preferredListIndex(stream, preferredLogins);
		const isFollowed = followedLogins.has(stream.login);
		return (isUnearnedPreferred ? 0 : 1e5) + (doesMatchTitle ? 0 : 1e4) + (preferredIndex === -1 ? 1e3 : preferredIndex) + (isFollowed ? 0 : 1);
	}
	function softRuleOrder(rule, ruleIndex, stream, preferredLogins, followedLogins, titleMatches, unearnedAchievementGroups) {
		return ruleIndex * 1e6 + softRuleTiebreakOrder(stream, preferredLogins, followedLogins, titleMatches, unearnedAchievementGroups, { doesScoreUnearned: rule === "doubleArp" || rule === "doubleArpTitle" });
	}
	function twitchStreamPreferenceRank(stream, context) {
		if (context.blockedLogins.some((login) => isLoginMatch(stream, login))) return {
			tier: 2,
			order: 0
		};
		const preferRegex = context.titlePreferRegex;
		const titleMatches = preferRegex ? (candidate) => preferRegex.test(candidate.title) : void 0;
		for (const [index, rule] of context.ruleOrder.entries()) if (doesStreamMatchRule(rule, stream, context.preferredLogins, context.followedLogins, titleMatches)) return {
			tier: 0,
			order: softRuleOrder(rule, index, stream, context.preferredLogins, context.followedLogins, titleMatches, context.unearnedAchievementGroups)
		};
		return {
			tier: 1,
			order: 0
		};
	}
	function compareTwitchPreferenceRanks(left, right) {
		if (left.tier !== right.tier) return left.tier - right.tier;
		if (left.order !== right.order) return left.order - right.order;
		return left.index - right.index;
	}
	function twitchHeadingGroup(text) {
		return headingGroup(text);
	}
	function pickFromPool(streams, reason, isMatch) {
		const stream = pickRandom(streams.filter((candidate) => isMatch(candidate)));
		return stream ? {
			stream,
			reason
		} : void 0;
	}
	function pickPreferred(candidates, preferredLogins) {
		for (const preferred of preferredLogins) {
			const stream = candidates.find((candidate) => isLoginMatch(candidate, preferred));
			if (stream) return {
				stream,
				reason: "preferred"
			};
		}
	}
	function narrowBySoftTiebreakers(pool, preferredLogins, followedLogins, titleMatches, unearnedAchievementGroups, options) {
		let current = [...pool];
		if (options.doesPreferUnearned && unearnedAchievementGroups.size > 0) {
			const unearned = current.filter((stream) => isUnearnedAchievementGroup(stream.group, unearnedAchievementGroups));
			if (unearned.length > 0) current = unearned;
		}
		if (titleMatches) {
			const titled = current.filter((stream) => titleMatches(stream));
			if (titled.length > 0) current = titled;
		}
		const preferred = current.filter((stream) => preferredListIndex(stream, preferredLogins) !== -1);
		if (preferred.length > 0) return preferred.toSorted((left, right) => preferredListIndex(left, preferredLogins) - preferredListIndex(right, preferredLogins));
		const followed = current.filter((stream) => followedLogins.has(stream.login));
		return followed.length > 0 ? followed : current;
	}
	function pickDoubleArpPool(candidates, reason, isMatch, preferredLogins, followedLogins, titleMatches, unearnedAchievementGroups) {
		const matched = candidates.filter((stream) => isMatch(stream));
		if (matched.length === 0) return;
		const pool = narrowBySoftTiebreakers(matched, preferredLogins, followedLogins, reason === "doubleArp" ? titleMatches : void 0, unearnedAchievementGroups, { doesPreferUnearned: true });
		if (preferredLogins.length > 0) {
			const preferred = pickPreferred(pool, preferredLogins);
			if (preferred) return {
				stream: preferred.stream,
				reason
			};
		}
		const stream = pickRandom(pool);
		return stream ? {
			stream,
			reason
		} : void 0;
	}
	function pickForRule(rule, candidates, preferredLogins, followedLogins, titleMatches, unearnedAchievementGroups) {
		if (rule === "preferred") {
			if (preferredLogins.length === 0) return;
			return pickPreferred(candidates, preferredLogins);
		}
		if (rule === "followed") {
			if (followedLogins.size === 0) return;
			return pickFromPool(candidates, "followed", (stream) => followedLogins.has(stream.login));
		}
		if (rule === "doubleArpTitle") {
			if (!titleMatches) return;
			return pickDoubleArpPool(candidates, "doubleArpTitle", (stream) => isDoubleArp(stream) && titleMatches(stream), preferredLogins, followedLogins, titleMatches, unearnedAchievementGroups);
		}
		if (rule === "doubleArp") return pickDoubleArpPool(candidates, "doubleArp", isDoubleArp, preferredLogins, followedLogins, titleMatches, unearnedAchievementGroups);
		if (!titleMatches) return;
		const titled = candidates.filter((stream) => titleMatches(stream));
		if (titled.length === 0) return;
		const pool = narrowBySoftTiebreakers(titled, preferredLogins, followedLogins, void 0, unearnedAchievementGroups, { doesPreferUnearned: false });
		const preferred = pickPreferred(pool, preferredLogins);
		if (preferred) return {
			stream: preferred.stream,
			reason: "title"
		};
		return pickFromPool(pool, "title", () => true);
	}
	function pickTwitchStream(streams, options = {}) {
		const preferredLogins = options.preferredLogins ?? [];
		const blockedLogins = options.blockedLogins ?? [];
		const followedLogins = options.followedLogins ?? new Set();
		const ruleOrder = options.ruleOrder ?? DEFAULT_TWITCH_PICK_RULE_ORDER;
		const unearnedAchievementGroups = options.unearnedAchievementGroups ?? new Set();
		const titlePreferRegex = options.titlePreferRegex;
		const candidates = blockedLogins.length === 0 ? streams : streams.filter((stream) => !isBlockedStream(stream, blockedLogins));
		if (candidates.length === 0) return;
		const titleMatches = titlePreferRegex ? (stream) => titlePreferRegex.test(stream.title) : void 0;
		for (const rule of ruleOrder) {
			const pick = pickForRule(rule, candidates, preferredLogins, followedLogins, titleMatches, unearnedAchievementGroups);
			if (pick) return pick;
		}
		return pickFromPool(candidates, "random", () => true);
	}
	function doubleArpGroupLabel(stream) {
		if (stream.group === "featured") return "Featured";
		return stream.group === "nexus" ? "Nexus" : "Hive";
	}
	function pickReasonLabel(pick, titlePattern) {
		if (pick.reason === "preferred") return "preferred";
		if (pick.reason === "followed") return "followed";
		if (pick.reason === "doubleArpTitle") return `${doubleArpGroupLabel(pick.stream)}, 2x ARP, /${titlePattern}/i`;
		if (pick.reason === "doubleArp") return `${doubleArpGroupLabel(pick.stream)}, 2x ARP`;
		if (pick.reason === "title") return `/${titlePattern}/i`;
		return "random";
	}
	function isQuestsPage() {
		let path = location.pathname;
		while (path.endsWith("/") && path.length > 1) path = path.slice(0, -1);
		return path.endsWith("/quests") && !path.includes("/steam/quests");
	}
	async function loadTwitchStreamsDocument() {
		if (isQuestsPage()) return document;
		try {
			const response = await fetch(QUESTS_PATH, { headers: { Accept: "text/html" } });
			return response.ok ? new DOMParser().parseFromString(await response.text(), "text/html") : void 0;
		} catch (error) {
			console.warn("[AWA Toolkit] Failed to fetch Twitch streams", error);
			return;
		}
	}
	async function handleOpenTwitchStream() {
		const settings = await getArtifactSettings();
		const questsDocument = await loadTwitchStreamsDocument();
		if (!questsDocument) {
			await showAoAlert("Could not load the Quests page to find live Twitch streams.");
			return;
		}
		const scraped = scrapeLiveTwitchStreams(questsDocument);
		const [titles, followedLogins, achievementSnapshot] = await Promise.all([
			fetchTwitchStreamTitles(scraped.map((stream) => stream.login)),
			getFollowedTwitchLogins(),
			loadAchievementSnapshot()
		]);
		const streams = mergeStreamTitles(scraped, titles);
		const titlePreferRegex = compileTwitchTitlePreferRegex(settings.twitchTitlePreferPattern);
		const pick = pickTwitchStream(streams, {
			preferredLogins: settings.preferredTwitchStreamers,
			blockedLogins: settings.blockedTwitchStreamers,
			followedLogins,
			...titlePreferRegex && { titlePreferRegex },
			ruleOrder: settings.twitchPickRuleOrder,
			unearnedAchievementGroups: unearnedTwitchAchievementGroups(achievementSnapshot)
		});
		if (!pick) {
			await showAoAlert(streams.length > 0 ? "Every listed live stream is on your Never watch list. Remove a block or wait for someone else to go live." : "No live participating Twitch streams were listed. Try again when someone is online.");
			return;
		}
		showAoToast(`Opening ${pick.stream.displayName} (${pickReasonLabel(pick, settings.twitchTitlePreferPattern)})`);
		await _GM.openInTab(pick.stream.url, { active: true });
	}
	function bindOpenTwitchButtons(root) {
		for (const button of root.querySelectorAll(".ao-twitch-btn")) button.addEventListener("click", () => {
			if (button.disabled) return;
			button.disabled = true;
			const previous = button.textContent;
			button.textContent = "Picking…";
			handleOpenTwitchStream().finally(() => {
				button.disabled = false;
				button.textContent = previous;
			});
		});
	}
	async function saveTeamsCache(rosters) {
		await _GM.setValue(TEAMS_CACHE_KEY, JSON.stringify(rosters));
	}
	function normalizeLogins(users = []) {
		const members = users;
		const logins = [];
		const seen = new Set();
		for (const user of members) {
			const login = user.user_login.trim().toLowerCase();
			if (!login || seen.has(login)) continue;
			seen.add(login);
			logins.push(login);
		}
		return logins.toSorted((left, right) => left.localeCompare(right));
	}
	async function fetchTeamLogins(accessToken, teamName) {
		return normalizeLogins((await helixGetData(`/teams?name=${encodeURIComponent(teamName)}`, accessToken)).data[0]?.users);
	}
	async function refreshAwaTwitchTeamRosters() {
		const accessToken = await getValidAccessToken();
		if (!accessToken) return;
		try {
			const [hive, nexus] = await Promise.all([fetchTeamLogins(accessToken, TWITCH_HIVE_TEAM), fetchTeamLogins(accessToken, TWITCH_NEXUS_TEAM)]);
			const rosters = {
				fetchedAt: new Date().toISOString(),
				hive,
				nexus
			};
			await saveTeamsCache(rosters);
			return rosters;
		} catch (error) {
			console.warn("[AWA Toolkit] Helix team rosters failed", error);
			return;
		}
	}
	function manualRefreshCooldownRemainingMs() {
		return Math.max(0, manualRefreshGate.lastAt + TWITCH_MANUAL_REFRESH_COOLDOWN_MS - Date.now());
	}
	function refreshButtonTitle(isCoolingDown) {
		if (isCoolingDown) return `Wait ${Math.ceil(manualRefreshCooldownRemainingMs() / 1e3)}s before refreshing again`;
		return "Refresh follows & titles if older than 5 minutes (once per minute)";
	}
	function syncRefreshButtonCooldown(root) {
		const refresh = root.querySelector("#ao-twitch-refresh");
		if (!refresh || refresh.hidden) return;
		const remaining = manualRefreshCooldownRemainingMs();
		refresh.disabled = remaining > 0;
		refresh.title = refreshButtonTitle(remaining > 0);
		if (manualRefreshGate.timer !== void 0) {
			clearTimeout(manualRefreshGate.timer);
			manualRefreshGate.timer = void 0;
		}
		if (remaining > 0) manualRefreshGate.timer = setTimeout(() => {
			manualRefreshGate.timer = void 0;
			syncRefreshButtonCooldown(root);
		}, Math.min(remaining, 1e3));
	}
	function authControls(root) {
		const status = root.querySelector("#ao-twitch-auth-status") ?? void 0;
		return {
			status,
			identity: status?.closest(".ao-twitch-auth-identity") ?? void 0,
			connect: root.querySelector("#ao-twitch-connect") ?? void 0,
			disconnect: root.querySelector("#ao-twitch-disconnect") ?? void 0,
			refresh: root.querySelector("#ao-twitch-refresh") ?? void 0
		};
	}
	function authRowElement(root) {
		return root.querySelector("#ao-twitch-auth-row") ?? void 0;
	}
	function isCompactAuthRow(root) {
		return authRowElement(root)?.classList.contains("ao-twitch-auth-compact") === true;
	}
	function isSettingsAuthRow(root) {
		return authRowElement(root)?.classList.contains("ao-twitch-auth-settings") === true;
	}
	function connectedStatusLabel(login, isCompact, isSettings) {
		if (isCompact) return `Twitch: ${login}`;
		if (isSettings) return `Connected as: ${login}`;
		return `Twitch account: ${login}`;
	}
	function paintConnectedAuth(root, login, controls) {
		const { status, identity, connect, disconnect, refresh } = controls;
		if (!status || !connect || !disconnect) return;
		status.hidden = false;
		if (identity) identity.hidden = false;
		status.textContent = connectedStatusLabel(login, isCompactAuthRow(root), isSettingsAuthRow(root));
		status.title = "Twitch login used for follows, titles, and Open stream — not your AWA username";
		status.classList.remove("ao-muted", "ao-twitch-auth-disconnected");
		status.classList.add("ao-twitch-auth-connected");
		connect.hidden = true;
		disconnect.hidden = false;
		if (!refresh) return;
		refresh.hidden = false;
		syncRefreshButtonCooldown(root);
	}
	function paintDisconnectedAuth(root, controls) {
		const { status, identity, connect, disconnect, refresh } = controls;
		if (!status || !connect || !disconnect) return;
		if (isCompactAuthRow(root)) {
			status.textContent = "";
			status.hidden = true;
			if (identity) identity.hidden = true;
		} else {
			status.textContent = "Not connected";
			status.hidden = false;
			if (identity) identity.hidden = false;
		}
		status.removeAttribute("title");
		status.classList.add("ao-muted", "ao-twitch-auth-disconnected");
		status.classList.remove("ao-twitch-auth-connected");
		connect.hidden = false;
		disconnect.hidden = true;
		if (!refresh) return;
		refresh.hidden = true;
		refresh.disabled = true;
	}
	async function paintTwitchAuthStatus(root) {
		const controls = authControls(root);
		if (!controls.status || !controls.connect || !controls.disconnect) return;
		const auth = await getTwitchAuthStatus();
		if (auth.connected) {
			paintConnectedAuth(root, auth.login, controls);
			return;
		}
		paintDisconnectedAuth(root, controls);
	}
	async function paintAllTwitchAuthStatuses() {
		const rows = [...document.querySelectorAll(".ao-twitch-auth-mount")];
		const roots = new Set();
		for (const row of rows) {
			const host = row.closest("#ao-twitch-page-auth, #ao-twitch-settings, details.ao-advanced") ?? row.parentElement ?? row;
			roots.add(host);
		}
		await Promise.all([...roots].map((mount) => paintTwitchAuthStatus(mount)));
	}
	async function handleTwitchConnect(root, options = {}) {
		const connect = root.querySelector("#ao-twitch-connect");
		if (connect) {
			connect.disabled = true;
			connect.textContent = "Connecting…";
		}
		try {
			const device = await startTwitchDeviceCode();
			await _GM.openInTab(device.verificationUri, { active: true });
			showAoToast(`Enter ${device.userCode} on Twitch — waiting…`);
			const session = await pollTwitchDeviceToken(device);
			refreshAwaTwitchTeamRosters();
			showAoToast(`Connected as: ${session.login}`);
			await paintAllTwitchAuthStatuses();
			options.onConnected?.();
		} catch (error) {
			console.warn("[AWA Toolkit] Twitch connect failed", error);
			await showAoAlert(error instanceof Error ? error.message : "Twitch connect failed. Try again.", "Twitch connect");
			await paintAllTwitchAuthStatuses();
		} finally {
			if (connect) {
				connect.disabled = false;
				connect.textContent = isCompactAuthRow(root) ? "Connect" : "Connect Twitch";
			}
		}
	}
	async function handleTwitchDisconnect() {
		if (!await didConfirmAoDialog("Disconnect Twitch? Stream titles and follow priority will stop until you connect again.", {
			title: "Disconnect Twitch?",
			confirmLabel: "Disconnect"
		})) return;
		await clearTwitchAuthSession();
		await clearTwitchFollowsCache();
		showAoToast("Twitch disconnected");
		await paintAllTwitchAuthStatuses();
	}
	function minutesLabel(ms) {
		const minutes = Math.round(ms / 6e4);
		return minutes === 1 ? "1m" : `${minutes}m`;
	}
	async function handleTwitchCacheRefresh(root, options = {}) {
		const cooldownRemaining = manualRefreshCooldownRemainingMs();
		if (cooldownRemaining > 0) {
			showAoToast(`Wait ${Math.ceil(cooldownRemaining / 1e3)}s before refreshing again`);
			syncRefreshButtonCooldown(root);
			return;
		}
		manualRefreshGate.lastAt = Date.now();
		syncRefreshButtonCooldown(root);
		try {
			const logins = options.titleLogins?.() ?? [];
			const [follows, titles] = await Promise.all([refreshFollowedTwitchLoginsIfOlderThan(TWITCH_MANUAL_REFRESH_MIN_AGE_MS), refreshTwitchStreamTitlesIfOlderThan(logins, TWITCH_MANUAL_REFRESH_MIN_AGE_MS)]);
			if (follows === "disconnected" && titles === "disconnected") {
				await showAoAlert("Connect Twitch first to refresh follows and titles.", "Twitch refresh");
				await paintTwitchAuthStatus(root);
				return;
			}
			if (!(follows === "refreshed" || titles === "refreshed")) {
				showAoToast(`Follows & titles already fresh (<${minutesLabel(TWITCH_MANUAL_REFRESH_MIN_AGE_MS)})`);
				return;
			}
			const parts = [];
			if (follows === "refreshed") parts.push("follows");
			if (titles === "refreshed") parts.push(logins.length > 0 ? "titles" : "title cache");
			showAoToast(`Updated ${parts.join(" + ")}`);
			options.onRefreshed?.();
		} catch (error) {
			console.warn("[AWA Toolkit] Twitch cache refresh failed", error);
			await showAoAlert(error instanceof Error ? error.message : "Refresh failed. Try again.", "Twitch refresh");
		} finally {
			syncRefreshButtonCooldown(root);
		}
	}
	function bindTwitchAuthControls(root, options = {}) {
		if (!root.querySelector("#ao-twitch-auth-row")) return;
		paintTwitchAuthStatus(root);
		root.querySelector("#ao-twitch-connect")?.addEventListener("click", () => {
			handleTwitchConnect(root, options);
		});
		root.querySelector("#ao-twitch-disconnect")?.addEventListener("click", () => {
			handleTwitchDisconnect();
		});
		root.querySelector("#ao-twitch-refresh")?.addEventListener("click", () => {
			handleTwitchCacheRefresh(root, options);
		});
		root.querySelector("#ao-twitch-settings")?.addEventListener("click", () => {
			Promise.resolve().then(() => (init_settingsPopup_DRD9jZMb(), settingsPopup_DRD9jZMb_exports)).then(({ openTwitchSettingsPopup }) => {
				openTwitchSettingsPopup();
			});
		});
	}
	function refreshButtonHtml() {
		return `<button type="button" id="ao-twitch-refresh" class="ao-twitch-auth-icon" hidden title="Refresh follows &amp; titles older than 5 minutes (once per minute)" aria-label="Refresh Twitch caches">↻</button>`;
	}
	function settingsButtonHtml() {
		return `<button type="button" id="ao-twitch-settings" class="ao-twitch-auth-icon" title="Twitch settings" aria-label="Twitch settings"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a7.2 7.2 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.57.23-1.11.54-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.77 8.87a.48.48 0 0 0 .12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.89 14.52a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.3.59.22l2.39-.96c.5.4 1.05.71 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.57-.23 1.11-.54 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.49.49 0 0 0-.12-.61l-2.03-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z"/></svg></button>`;
	}
	function renderTwitchAuthControlsHtml(options = {}) {
		if (options.compact === true) return `
      <span id="ao-twitch-auth-row" class="ao-twitch-auth-mount ao-twitch-auth-compact">
        <span class="ao-twitch-auth-identity">
          <span id="ao-twitch-auth-status" class="ao-muted">Twitch:…</span>
          ${refreshButtonHtml()}
        </span>
        ${settingsButtonHtml()}
        <button type="button" id="ao-twitch-connect" class="ao-secondary ao-twitch-auth-btn">Connect</button>
        <button type="button" id="ao-twitch-disconnect" class="ao-secondary ao-twitch-auth-btn" hidden>Disconnect</button>
      </span>
    `;
		if (options.settings === true) return `
      <div class="ao-row ao-twitch-auth-mount ao-twitch-auth-row ao-twitch-auth-settings" id="ao-twitch-auth-row">
        <span class="ao-twitch-auth-identity ao-twitch-auth-identity-wide">
          <span id="ao-twitch-auth-status" class="ao-muted">Checking Twitch…</span>
        </span>
        <button type="button" id="ao-twitch-connect" class="ao-secondary ao-twitch-auth-btn">Connect Twitch</button>
        <button type="button" id="ao-twitch-disconnect" class="ao-secondary ao-twitch-auth-btn" hidden>Disconnect</button>
      </div>
    `;
		return `
    <div class="ao-row ao-twitch-auth-mount ao-twitch-auth-row" id="ao-twitch-auth-row">
      <span class="ao-twitch-auth-identity">
        <span id="ao-twitch-auth-status" class="ao-muted">Checking…</span>
        ${refreshButtonHtml()}
      </span>
      ${settingsButtonHtml()}
      <button type="button" id="ao-twitch-connect" class="ao-secondary ao-twitch-auth-btn">Connect Twitch</button>
      <button type="button" id="ao-twitch-disconnect" class="ao-secondary ao-twitch-auth-btn" hidden>Disconnect</button>
    </div>
  `;
	}
	function normalizedPath() {
		let path = location.pathname;
		while (path.endsWith("/") && path.length > 1) path = path.slice(0, -1);
		return path;
	}
	function isTwitchStreamsSurface() {
		const path = normalizedPath();
		if (path.endsWith("/twitch/live")) return true;
		if (path.includes("/control-center") && !path.includes("/battle-pass")) return true;
		return path.endsWith("/quests") && !path.includes("/steam/quests");
	}
	function loginFromHref(href) {
		try {
			const url = new URL(href, location.origin);
			if (!TWITCH_HOST.test(url.hostname)) return;
			const login = url.pathname.replace(/^\//, "").split("/", 1)[0];
			return login ? login.toLowerCase() : void 0;
		} catch {
			return;
		}
	}
	function findWatchTwitchCard() {
		return findActivityCard(document, /^Watch Twitch$/i);
	}
	function findLivePageRoot() {
		const heading = [...document.querySelectorAll("h1")].find((element) => /available streams/i.test(element.textContent));
		return heading?.closest("main") ?? heading?.parentElement ?? void 0;
	}
	function collectLoginsFromQuestCard(card) {
		const body = card.querySelector(".user-profile__card-body") ?? card;
		const logins = [];
		const seen = new Set();
		for (const row of body.querySelectorAll(".card-table-row")) {
			const login = loginFromHref(row.querySelector("a[href*=\"twitch.tv\"]")?.getAttribute("href") ?? "");
			if (!login || seen.has(login)) continue;
			seen.add(login);
			logins.push(login);
		}
		return logins;
	}
	function collectLoginsFromLivePage(root) {
		const logins = [];
		const seen = new Set();
		for (const media of root.querySelectorAll(".media")) {
			const login = loginFromHref(media.querySelector("a[href*=\"twitch.tv\"]")?.getAttribute("href") ?? "");
			if (!login || seen.has(login)) continue;
			seen.add(login);
			logins.push(login);
		}
		return logins;
	}
	function doesMarkedSlotNeedFill(slot, attribute) {
		if (!slot?.hasAttribute(attribute)) return true;
		const marked = slot.getAttribute(attribute) ?? "";
		return slot.textContent.trim() !== marked;
	}
	function titleSlotCandidate(parent) {
		return parent.querySelector(`[${CSS.escape(TITLE_ATTR)}]`) ?? [...parent.querySelectorAll(".small")].find((element) => !element.hasAttribute(GAME_ATTR)) ?? void 0;
	}
	function doesHelixInfoNeedFill(parent) {
		if (!parent) return true;
		return doesMarkedSlotNeedFill(titleSlotCandidate(parent), TITLE_ATTR) || doesMarkedSlotNeedFill(parent.querySelector(`[${CSS.escape(GAME_ATTR)}]`) ?? void 0, GAME_ATTR);
	}
	function ensureTitleSlot(parent) {
		const marked = parent.querySelector(`[${CSS.escape(TITLE_ATTR)}]`);
		if (marked) return marked;
		const small = [...parent.querySelectorAll(".small")].find((element) => !element.hasAttribute(GAME_ATTR));
		if (small) return small;
		const slot = document.createElement("div");
		slot.className = "small";
		parent.append(slot);
		return slot;
	}
	function ensureGameSlot(parent) {
		const marked = parent.querySelector(`[${CSS.escape(GAME_ATTR)}]`);
		if (marked) return marked;
		const slot = document.createElement("div");
		slot.className = "small";
		slot.style.opacity = "0.85";
		const titleSlot = parent.querySelector(`[${CSS.escape(TITLE_ATTR)}]`);
		if (titleSlot) titleSlot.before(slot);
		else {
			const firstSmall = parent.querySelector(".small");
			if (firstSmall) firstSmall.before(slot);
			else parent.append(slot);
		}
		return slot;
	}
	function applyTitle(parent, title) {
		if (!title) return;
		const slot = ensureTitleSlot(parent);
		if (slot.getAttribute(TITLE_ATTR) === title && slot.textContent === title) return;
		slot.textContent = title;
		slot.setAttribute(TITLE_ATTR, title);
	}
	function applyGame(parent, game) {
		if (!game) {
			const slot = ensureGameSlot(parent);
			slot.textContent = "";
			slot.setAttribute(GAME_ATTR, "");
			slot.setAttribute("hidden", "");
			return;
		}
		const slot = ensureGameSlot(parent);
		slot.removeAttribute("hidden");
		if (slot.getAttribute(GAME_ATTR) === game && slot.textContent === game) return;
		slot.textContent = game;
		slot.setAttribute(GAME_ATTR, game);
	}
	function applyHelixInfo(parent, info) {
		applyGame(parent, info.game);
		applyTitle(parent, info.title);
	}
	function applyFollowingBadge(nameHost, isFollowing) {
		const existing = nameHost.querySelector(`[${CSS.escape(FOLLOWING_ATTR)}]`);
		if (!isFollowing) {
			existing?.remove();
			return;
		}
		if (existing) return;
		const badge = document.createElement("span");
		badge.setAttribute(FOLLOWING_ATTR, "1");
		badge.textContent = "Following";
		badge.style.cssText = "display:inline-block;margin-left:8px;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:600;line-height:1.4;vertical-align:middle;background:rgba(0,188,140,0.2);color:#00bc8c;border:1px solid rgba(0,188,140,0.45);";
		nameHost.append(badge);
	}
	function questRowNameHost(row) {
		const details = row.querySelector(".quest-list__quest-details");
		if (!details) return;
		return [...details.children].find((child) => !child.classList.contains("small")) ?? details;
	}
	function liveMediaNameHost(media) {
		return media.querySelector(".media-body")?.querySelector("h5") ?? void 0;
	}
	function collectQuestLoginsNeedingTitles(card) {
		const body = card.querySelector(".user-profile__card-body") ?? card;
		const logins = [];
		const seen = new Set();
		for (const row of body.querySelectorAll(".card-table-row")) {
			const login = loginFromHref(row.querySelector("a[href*=\"twitch.tv\"]")?.getAttribute("href") ?? "");
			if (!login || seen.has(login)) continue;
			if (!doesHelixInfoNeedFill(row.querySelector(".quest-list__quest-details") ?? void 0)) continue;
			seen.add(login);
			logins.push(login);
		}
		return logins;
	}
	function rowHelixTitle(row) {
		const marked = row.querySelector(`[${CSS.escape(TITLE_ATTR)}]`);
		if (marked) return marked.textContent.replaceAll(/\s+/g, " ").trim();
		const details = row.querySelector(".quest-list__quest-details");
		if (!details) return "";
		for (const small of details.querySelectorAll(":scope > .small")) {
			if (small.hasAttribute(GAME_ATTR)) continue;
			return small.textContent.replaceAll(/\s+/g, " ").trim();
		}
		return "";
	}
	function rowDisplayName(row, login) {
		return ([...row.querySelector(".quest-list__quest-details")?.children ?? []].find((child) => !child.classList.contains("small"))?.textContent ?? row.querySelector("img")?.getAttribute("alt") ?? login).replaceAll(/\s+/g, " ").trim() || login;
	}
	function didSortRowsByPreference(rows, group, context) {
		if (rows.length < 2) return false;
		const ranked = rows.map((row, index) => {
			const login = loginFromHref(row.querySelector("a[href*=\"twitch.tv\"]")?.getAttribute("href") ?? "") ?? `unknown-${String(index)}`;
			const rank = twitchStreamPreferenceRank({
				login,
				displayName: rowDisplayName(row, login),
				title: rowHelixTitle(row),
				group
			}, context);
			return {
				row,
				index,
				tier: rank.tier,
				order: rank.order
			};
		});
		ranked.sort(compareTwitchPreferenceRanks);
		let isChanged = false;
		for (const [index, item] of ranked.entries()) if (item.row !== rows[index]) {
			isChanged = true;
			break;
		}
		if (!isChanged) return false;
		let reference = rows[0]?.previousElementSibling ?? void 0;
		for (const item of ranked) {
			if (reference) reference.after(item.row);
			else item.row.parentElement?.append(item.row);
			reference = item.row;
		}
		return true;
	}
	function sortHeadingRowSections(root, context) {
		const nodes = [...root.querySelectorAll(".card-table-heading, .card-table-row")];
		let sectionRows = [];
		let sectionGroup = "partner";
		const flush = () => {
			if (sectionRows.length === 0) return;
			didSortRowsByPreference(sectionRows, sectionGroup, context);
			sectionRows = [];
		};
		for (const node of nodes) {
			if (node.classList.contains("card-table-heading")) {
				flush();
				sectionGroup = twitchHeadingGroup(node.textContent) ?? "partner";
				continue;
			}
			sectionRows.push(node);
		}
		flush();
	}
	function sortQuestCardByPreference(card, context) {
		sortHeadingRowSections(card.querySelector(".user-profile__card-body") ?? card, context);
	}
	async function preferenceContextForSort(followed) {
		const [settings, achievementSnapshot] = await Promise.all([getArtifactSettings(), loadAchievementSnapshot()]);
		const titlePreferRegex = compileTwitchTitlePreferRegex(settings.twitchTitlePreferPattern);
		return {
			preferredLogins: settings.preferredTwitchStreamers,
			blockedLogins: settings.blockedTwitchStreamers,
			followedLogins: followed,
			ruleOrder: settings.twitchPickRuleOrder,
			unearnedAchievementGroups: unearnedTwitchAchievementGroups(achievementSnapshot),
			...titlePreferRegex && { titlePreferRegex }
		};
	}
	async function enrichQuestCard(card, followed) {
		const body = card.querySelector(".user-profile__card-body") ?? card;
		if (collectLoginsFromQuestCard(card).length === 0) return;
		const needingTitles = collectQuestLoginsNeedingTitles(card);
		const titles = needingTitles.length > 0 && await getValidAccessToken() ? await fetchTwitchStreamTitles(needingTitles) : new Map();
		for (const row of body.querySelectorAll(".card-table-row")) {
			const login = loginFromHref(row.querySelector("a[href*=\"twitch.tv\"]")?.getAttribute("href") ?? "");
			if (!login) continue;
			const details = row.querySelector(".quest-list__quest-details");
			const info = titles.get(login);
			if (info && details) applyHelixInfo(details, info);
			const nameHost = questRowNameHost(row);
			if (nameHost) applyFollowingBadge(nameHost, followed.has(login));
		}
		domWriteGate.quiet = true;
		try {
			sortQuestCardByPreference(card, await preferenceContextForSort(followed));
		} finally {
			domWriteGate.quiet = false;
		}
	}
	function collectLiveLoginsNeedingTitles(root) {
		const logins = [];
		const seen = new Set();
		for (const media of root.querySelectorAll(".media")) {
			const login = loginFromHref(media.querySelector("a[href*=\"twitch.tv\"]")?.getAttribute("href") ?? "");
			if (!login || seen.has(login)) continue;
			if (!doesHelixInfoNeedFill(media.querySelector(".media-body") ?? void 0)) continue;
			seen.add(login);
			logins.push(login);
		}
		return logins;
	}
	function sortLivePageByPreference(root, context) {
		if (root.querySelector(".card-table-heading")) {
			sortHeadingRowSections(root, context);
			return;
		}
		didSortRowsByPreference([...root.querySelectorAll(".media")].filter((element) => element.querySelector("a[href*=\"twitch.tv\"]")), "partner", context);
	}
	async function enrichLivePage(root, followed) {
		if (collectLoginsFromLivePage(root).length === 0) return;
		const needingTitles = collectLiveLoginsNeedingTitles(root);
		const titles = needingTitles.length > 0 && await getValidAccessToken() ? await fetchTwitchStreamTitles(needingTitles) : new Map();
		for (const media of root.querySelectorAll(".media")) {
			const login = loginFromHref(media.querySelector("a[href*=\"twitch.tv\"]")?.getAttribute("href") ?? "");
			if (!login) continue;
			const body = media.querySelector(".media-body");
			const info = titles.get(login);
			if (info && body) applyHelixInfo(body, info);
			const nameHost = liveMediaNameHost(media);
			if (nameHost) applyFollowingBadge(nameHost, followed.has(login));
		}
		domWriteGate.quiet = true;
		try {
			sortLivePageByPreference(root, await preferenceContextForSort(followed));
		} finally {
			domWriteGate.quiet = false;
		}
	}
	function ensurePageAuthBar(place) {
		ensureOptimizerStyles();
		let host = document.querySelector(`#${AUTH_HOST_ID}`);
		if (host?.isConnected) return host;
		host?.remove();
		host = document.createElement("div");
		host.id = AUTH_HOST_ID;
		host.innerHTML = renderTwitchAuthControlsHtml({ compact: true });
		place(host);
		bindTwitchAuthControls(host, {
			onConnected: () => {
				refreshPageEnhancements();
			},
			titleLogins: () => collectPageTwitchLogins(),
			onRefreshed: () => {
				refreshPageEnhancements();
			}
		});
		return host;
	}
	function collectPageTwitchLogins() {
		const card = findWatchTwitchCard();
		if (card) return collectLoginsFromQuestCard(card);
		const liveRoot = findLivePageRoot();
		return liveRoot ? collectLoginsFromLivePage(liveRoot) : [];
	}
	function injectAuthBar() {
		const liveRoot = findLivePageRoot();
		if (liveRoot) {
			const heading = liveRoot.querySelector("h1");
			if (heading) ensurePageAuthBar((host) => {
				heading.after(host);
			});
			return;
		}
		const card = findWatchTwitchCard();
		if (!card) return;
		const body = card.querySelector(".user-profile__card-body");
		if (body) ensurePageAuthBar((host) => {
			body.prepend(host);
		});
	}
	function doesPageStillNeedHelixInfo() {
		const card = findWatchTwitchCard();
		if (card && collectQuestLoginsNeedingTitles(card).length > 0) return true;
		const liveRoot = findLivePageRoot();
		return Boolean(liveRoot && collectLiveLoginsNeedingTitles(liveRoot).length > 0);
	}
	function scheduleMissingHelixInfoRetry() {
		if (missingInfoRetry.timer !== void 0) {
			clearTimeout(missingInfoRetry.timer);
			missingInfoRetry.timer = void 0;
		}
		if (!doesPageStillNeedHelixInfo()) return;
		missingInfoRetry.timer = setTimeout(() => {
			missingInfoRetry.timer = void 0;
			refreshPageEnhancements();
		}, MISSING_HELIX_RETRY_MS);
	}
	async function refreshPageEnhancements() {
		if (!isTwitchStreamsSurface()) return;
		injectAuthBar();
		const followed = await getFollowedTwitchLogins();
		const card = findWatchTwitchCard();
		if (card) await enrichQuestCard(card, followed);
		const liveRoot = findLivePageRoot();
		if (liveRoot) await enrichLivePage(liveRoot, followed);
		scheduleMissingHelixInfoRetry();
	}
	function initTwitchQuestTitleInject() {
		if (!isTwitchStreamsSurface()) return;
		let timer;
		const schedule = () => {
			if (domWriteGate.quiet) return;
			if (timer !== void 0) clearTimeout(timer);
			timer = setTimeout(() => {
				timer = void 0;
				refreshPageEnhancements();
			}, 400);
		};
		refreshPageEnhancements();
		new MutationObserver(schedule).observe(document.documentElement, {
			childList: true,
			subtree: true
		});
	}
	function delay$1(ms) {
		return new Promise((resolve) => {
			setTimeout(resolve, ms);
		});
	}
	function titleFromSlug(slug) {
		const words = slug.replaceAll("-", " ").trim();
		return words ? words.replaceAll(/\b\w/g, (letter) => letter.toUpperCase()) : "New giveaway";
	}
	function titleFromCard(element) {
		const headingText = element.querySelector("h1, h2, h3, h4, .giveaways__listing-post-title, .post-title, .tile-title")?.textContent.replaceAll(/\s+/g, " ").trim();
		if (headingText) return headingText;
		return element.title.trim() || "";
	}
	function giveawayFromHref(href, title) {
		const match = SHOW_GIVEAWAY_HREF.exec(href);
		if (!match?.[1] || !match[2]) return;
		const id = match[1];
		const slug = match[2];
		return {
			id,
			title: title || titleFromSlug(slug),
			url: new URL(`/ucf/show/${id}/Giveaway/${slug}`, location.origin).href
		};
	}
	function addGiveaway(found, href, title) {
		const giveaway = giveawayFromHref(href, title);
		if (!giveaway) return;
		const existing = found.get(giveaway.id);
		if (!existing || giveaway.title.length > existing.title.length) found.set(giveaway.id, giveaway);
	}
	function withClaimed(giveaway, isClaimed) {
		return isClaimed === true ? {
			...giveaway,
			isClaimed: true
		} : giveaway;
	}
	function mergeGiveaways(groups) {
		const found = new Map();
		for (const group of groups) for (const giveaway of group) {
			const existing = found.get(giveaway.id);
			const isClaimed = existing?.isClaimed === true || giveaway.isClaimed === true;
			if (!existing || giveaway.title.length > existing.title.length) found.set(giveaway.id, withClaimed(giveaway, isClaimed));
			else if (isClaimed) found.set(giveaway.id, withClaimed(existing, true));
		}
		return found.values().toArray();
	}
	function isOfficialGiveawayListingPath(path) {
		return LISTING_PATH.test(path);
	}
	function scrapeGiveawayFromPath(pathOrUrl, title = "") {
		return giveawayFromHref(pathOrUrl, title);
	}
	function scrapeOfficialGiveawaysFromDocument(document_) {
		const found = new Map();
		for (const post of document_.querySelectorAll(".giveaways__listing-post, [data-url-link*=\"/ucf/show/\"]")) addGiveaway(found, post.dataset.urlLink ?? "", titleFromCard(post));
		for (const link of document_.querySelectorAll("a[href*=\"/ucf/show/\"][href*=\"/Giveaway/\"]")) addGiveaway(found, link.href, link.textContent.replaceAll(/\s+/g, " ").trim());
		const hrefMatches = document_.documentElement.getHTML().matchAll(new RegExp(SHOW_GIVEAWAY_HREF.source, "gi"));
		for (const match of hrefMatches) if (match[0]) addGiveaway(found, match[0], "");
		return found.values().toArray();
	}
	function scrapeLiveGiveaways() {
		const listing = isOfficialGiveawayListingPath(location.pathname) ? scrapeOfficialGiveawaysFromDocument(document) : [];
		const pageTitle = document.querySelector("h1, .ucf-title, .content-title")?.textContent.replaceAll(/\s+/g, " ").trim() ?? document.title.split("|", 1)[0]?.trim() ?? "";
		const current = scrapeGiveawayFromPath(location.pathname, pageTitle);
		return mergeGiveaways([listing, current ? [current] : []]);
	}
	function esiItemsFromPayload(data) {
		if (Array.isArray(data)) return data;
		if (typeof data === "object" && data && "data" in data) {
			const nested = data.data;
			if (Array.isArray(nested)) return nested;
		}
		return [];
	}
	function officialGiveawayFromEsi(item) {
		if (item.id === void 0) return;
		const id = String(item.id);
		const title = (item.title ?? item.name ?? "").trim() || titleFromSlug(item.slug ?? "");
		let url;
		if (item.url) url = new URL(item.url, location.origin).href;
		else if (item.slug) url = new URL(`/ucf/show/${id}/Giveaway/${item.slug}`, location.origin).href;
		else url = new URL(`/ucf/show/${id}/`, location.origin).href;
		const giveaway = {
			id,
			title,
			url
		};
		if (giveawayKeyStatus(id)?.status === "assigned") giveaway.isClaimed = true;
		return giveaway;
	}
	async function fetchEsiGiveawayPage(page) {
		const response = await fetch(`${ESI_GIVEAWAY_PATH}/${page}`, { headers: {
			Accept: "*/*",
			"X-Requested-With": "XMLHttpRequest"
		} });
		if (!response.ok) throw new Error(`ESI Giveaway page ${page} failed (${response.status})`);
		return esiItemsFromPayload(await response.json());
	}
	async function loadGiveawaysFromEsi() {
		const found = [];
		for (let page = 1; page <= MAX_ESI_PAGES; page += 1) {
			let items;
			try {
				items = await fetchEsiGiveawayPage(page);
			} catch (error) {
				if (page === 1) throw error;
				break;
			}
			if (items.length === 0) break;
			for (const item of items) {
				const giveaway = officialGiveawayFromEsi(item);
				if (giveaway) found.push(giveaway);
			}
		}
		return mergeGiveaways([found]);
	}
	async function fetchGiveawayDocument(path) {
		try {
			const response = await fetch(path, { headers: { Accept: "text/html" } });
			if (!response.ok) return;
			const html = await response.text();
			return new DOMParser().parseFromString(html, "text/html");
		} catch (error) {
			console.warn("[AWA Toolkit] Giveaway listing fetch failed:", error);
			return;
		}
	}
	async function openGiveawayListingFrame() {
		return new Promise((resolve) => {
			const iframe = document.createElement("iframe");
			iframe.setAttribute("aria-hidden", "true");
			iframe.style.cssText = "position:fixed;width:1px;height:1px;left:-9999px;top:0;opacity:0;pointer-events:none;border:0";
			const cleanup = () => {
				iframe.remove();
			};
			const timer = setTimeout(() => {
				cleanup();
				resolve(void 0);
			}, IFRAME_WAIT_MS);
			iframe.addEventListener("load", () => {
				clearTimeout(timer);
				delay$1(IFRAME_SETTLE_MS).then(() => {
					const document_ = iframe.contentDocument ?? void 0;
					cleanup();
					resolve(document_);
				});
			});
			iframe.addEventListener("error", () => {
				clearTimeout(timer);
				cleanup();
				resolve(void 0);
			});
			document.body.append(iframe);
			iframe.src = OFFICIAL_GIVEAWAYS_PATH;
		});
	}
	async function loadOfficialGiveaways() {
		const live = scrapeLiveGiveaways();
		try {
			const fromEsi = await loadGiveawaysFromEsi();
			if (fromEsi.length > 0) return mergeGiveaways([fromEsi, live]);
		} catch (error) {
			console.warn("[AWA Toolkit] ESI giveaway list failed:", error);
		}
		if (isOfficialGiveawayListingPath(location.pathname) && live.length > 0) return live;
		const fetched = await fetchGiveawayDocument(OFFICIAL_GIVEAWAYS_PATH);
		const fromFetch = fetched ? scrapeOfficialGiveawaysFromDocument(fetched) : [];
		if (fromFetch.length > 0) return mergeGiveaways([fromFetch, live]);
		const framed = await openGiveawayListingFrame();
		return mergeGiveaways([framed ? scrapeOfficialGiveawaysFromDocument(framed) : [], live]);
	}
	function absoluteAwaUrl(pathOrUrl) {
		return new URL(pathOrUrl, location.origin).href;
	}
	function notifyUrlForKind(kind) {
		if (kind === "swap") return absoluteAwaUrl(SHOWROOM_PATH);
		if (kind === "vault") return absoluteAwaUrl(VAULT_PATH);
		return absoluteAwaUrl(kind === "giveaway" ? OFFICIAL_GIVEAWAYS_PATH : CONTROL_CENTER_PATH$1);
	}
	function emptyLog() {
		return {
			scheduled: {},
			fired: {},
			seenGiveawayIds: [],
			seenVaultKeys: [],
			hasSeededGiveaways: false,
			hasSeededVaultItems: false
		};
	}
	function isRecord(value) {
		return typeof value === "object" && value !== null;
	}
	function isNotifyKind(value) {
		return typeof value === "string" && NOTIFY_KINDS.includes(value);
	}
	function optionalNumberIds(value) {
		if (!Array.isArray(value)) return;
		const ids = value.filter((id) => typeof id === "number");
		return ids.length > 0 ? ids : void 0;
	}
	function parseScheduledNotify(value) {
		if (!isRecord(value) || !isNotifyKind(value.kind) || typeof value.id !== "string" || typeof value.fireAt !== "number" || typeof value.title !== "string" || typeof value.body !== "string") return;
		const event = {
			id: value.id,
			kind: value.kind,
			fireAt: value.fireAt,
			title: value.title,
			body: value.body,
			url: typeof value.url === "string" && value.url ? value.url : notifyUrlForKind(value.kind)
		};
		const artifactIds = optionalNumberIds(value.artifactIds);
		if (artifactIds) event.artifactIds = artifactIds;
		if (typeof value.cycleId === "string" && value.cycleId) event.cycleId = value.cycleId;
		if (typeof value.targetHours === "number") event.targetHours = value.targetHours;
		return event;
	}
	function scheduledFromUnknown(value) {
		if (!isRecord(value)) return {};
		const scheduled = {};
		for (const [id, item] of Object.entries(value)) {
			const event = parseScheduledNotify(item);
			if (event) scheduled[id] = event;
		}
		return scheduled;
	}
	function stringListFromUnknown(value) {
		return Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.length > 0) : [];
	}
	function notifyLogFromUnknown(value) {
		const log = {
			scheduled: scheduledFromUnknown(value.scheduled),
			fired: firedFromUnknown(value.fired),
			seenGiveawayIds: stringListFromUnknown(value.seenGiveawayIds),
			seenVaultKeys: stringListFromUnknown(value.seenVaultKeys),
			hasSeededGiveaways: value.hasSeededGiveaways === true,
			hasSeededVaultItems: value.hasSeededVaultItems === true
		};
		if (typeof value.lastGiveawayCheckAt === "number") log.lastGiveawayCheckAt = value.lastGiveawayCheckAt;
		return log;
	}
	function firedFromUnknown(value) {
		if (!isRecord(value)) return {};
		const fired = {};
		for (const [id, at] of Object.entries(value)) if (typeof at === "number") fired[id] = at;
		return fired;
	}
	async function loadNotifyLog() {
		const raw = await _GM.getValue(NOTIFY_LOG_KEY);
		if (!raw) return emptyLog();
		try {
			const parsedUnknown = typeof raw === "string" ? JSON.parse(raw) : raw;
			return isRecord(parsedUnknown) ? notifyLogFromUnknown(parsedUnknown) : emptyLog();
		} catch (error) {
			console.error("[AWA Toolkit] Error parsing notification log:", error);
			return emptyLog();
		}
	}
	async function saveNotifyLog(log) {
		await _GM.setValue(NOTIFY_LOG_KEY, JSON.stringify(log));
	}
	function pruneFired(log, now) {
		for (const [id, at] of Object.entries(log.fired)) if (now - at > FIRED_KEEP_MS) Reflect.deleteProperty(log.fired, id);
	}
	function clearPendingTimers() {
		for (const timer of pendingTimers.values()) clearTimeout(timer);
		pendingTimers.clear();
	}
	function onNotifyClick(event, url) {
		event?.preventDefault();
		window.focus();
		const path = new URL(url, location.origin).pathname;
		if (location.pathname !== path) location.assign(path);
	}
	function isNotificationPermissionGranted() {
		return typeof Notification !== "undefined" && Notification.permission === "granted";
	}
	function didShowWebNotification(options) {
		if (!isNotificationPermissionGranted()) return false;
		const notification = new Notification(options.title, {
			body: options.text,
			icon: NOTIFY_ICON,
			tag: options.tag,
			requireInteraction: true
		});
		notification.addEventListener("click", () => {
			onNotifyClick(void 0, options.url);
			notification.close();
		});
		return true;
	}
	function didShowGmNotification(options) {
		if (typeof _GM.notification !== "function") return false;
		try {
			_GM.notification({
				title: options.title,
				text: options.text,
				image: NOTIFY_ICON,
				tag: options.tag,
				url: options.url,
				highlight: true,
				zombieTimeout: ZOMBIE_MS,
				zombieUrl: options.url,
				onclick: (event) => {
					onNotifyClick(event, options.url);
				}
			});
			return true;
		} catch (error) {
			console.error("[AWA Toolkit] GM.notification failed:", error);
			return false;
		}
	}
	function didShowBrowserNotification(options) {
		return didShowWebNotification(options) || didShowGmNotification(options);
	}
	function sortedIds(ids) {
		return [...ids].toSorted((left, right) => left - right);
	}
	function pendingSwapTarget(source) {
		const { result, settings } = source;
		const best = result.best;
		const current = result.current;
		if (best && !isSameLoadout(best.artifacts, current?.artifacts)) {
			const plan = planLoadoutChanges(best.artifacts, current, settings, result.slotLocks);
			if (plan.waitMs <= 0) return;
			const later = best.artifacts.filter((artifact) => plan.later.some((item) => item.artifactId === artifact.instanceId));
			return {
				artifacts: later.length > 0 ? later : best.artifacts,
				waitMs: plan.waitMs
			};
		}
		const deferred = result.deferredAllArp;
		return !deferred || deferred.waitMs <= 0 ? void 0 : {
			artifacts: deferred.artifacts,
			waitMs: deferred.waitMs
		};
	}
	function swapNotifyEvent(source, now) {
		const pending = pendingSwapTarget(source);
		if (!pending) return;
		const ids = sortedIds(pending.artifacts.map((artifact) => artifact.instanceId));
		const event = {
			id: `swap:${ids.join(",")}`,
			kind: "swap",
			fireAt: now + pending.waitMs,
			title: "Recommended swap ready",
			body: `You can equip ${loadoutLabel(pending.artifacts)} now.`,
			url: notifyUrlForKind("swap")
		};
		if (ids.length > 0) event.artifactIds = ids;
		return event;
	}
	function notifyTypeKeyForKind(kind) {
		return kind === "giveaway" ? "giveaways" : kind;
	}
	function isKindEnabled(source, kind) {
		return isNotificationTypeEnabled(source.settings, notifyTypeKeyForKind(kind));
	}
	function vaultNotifyEvent(source, now) {
		const cycleId = gameVaultCycleId(source.siteState);
		const opensAt = gameVaultOpensAtMs(source.siteState);
		if (!cycleId || opensAt === void 0 || opensAt <= now) return;
		return {
			id: `vault:${cycleId}`,
			kind: "vault",
			fireAt: opensAt,
			title: "Game Vault is open",
			body: "The monthly Game Vault window is live.",
			url: notifyUrlForKind("vault"),
			cycleId
		};
	}
	function communityNotifyEvent(source, now) {
		const community = source.siteState.communityEvent;
		if (!community || !canEarnCommunityEventArp(community)) return;
		const pending = breakDownCommunityEventPending(community);
		const eta = estimateNextCommunityUnlock(community, now);
		if (!eta || eta.etaMs <= 0 || pending.waitingCommunityArp <= 0) return;
		return {
			id: `community:${eta.targetHours}`,
			kind: "community",
			fireAt: now + eta.etaMs,
			title: "Community Event unlock",
			body: `${formatCommunityEventArp(pending.waitingCommunityArp)} should unlock around now.`,
			url: community.url ? absoluteAwaUrl(community.url) : notifyUrlForKind("community"),
			targetHours: eta.targetHours
		};
	}
	function collectUpcomingEvents(source, now) {
		const events = [];
		if (shouldScheduleSwap(source)) events.push(swapNotifyEvent(source, now));
		if (source.settings.browserNotifications && isKindEnabled(source, "vault")) events.push(vaultNotifyEvent(source, now));
		if (source.settings.browserNotifications && isKindEnabled(source, "community")) events.push(communityNotifyEvent(source, now));
		return events.filter((event) => event !== void 0);
	}
	function shouldShowNotifyForEvent(source, kind) {
		return source.settings.browserNotifications && isKindEnabled(source, kind);
	}
	function triggerAutoEquipOnSwapDue(source) {
		if (!isAutoEquipEnabled(source.settings)) return;
		Promise.resolve().then(() => (init_autoEquip_B1hCYALD(), autoEquip_B1hCYALD_exports)).then((autoEquip) => {
			autoEquip.onSwapScheduleDueForAutoEquip();
		});
	}
	function vaultItemKey(game) {
		return `${game.name}:${game.price}`;
	}
	function collectNewVaultItems(source, log, now) {
		const games = source.siteState.gameVault.filter((game) => game.inStock && game.isAuction !== true);
		if (games.length === 0) return [];
		const keys = games.map((game) => vaultItemKey(game));
		if (!log.hasSeededVaultItems) {
			log.seenVaultKeys = [...new Set([...log.seenVaultKeys, ...keys])];
			log.hasSeededVaultItems = true;
			return [];
		}
		const seen = new Set(log.seenVaultKeys);
		const events = [];
		for (const game of games) {
			const key = vaultItemKey(game);
			if (seen.has(key)) continue;
			seen.add(key);
			events.push({
				id: `vault-item:${key}`,
				kind: "vault",
				fireAt: now,
				title: "New Game Vault item",
				body: game.name,
				url: notifyUrlForKind("vault")
			});
		}
		log.seenVaultKeys = [...seen];
		return events;
	}
	function pruneSeenIds(ids, keep, max) {
		const keepSet = new Set(keep);
		const extras = ids.filter((id) => !keepSet.has(id));
		const extraBudget = Math.max(0, max - keep.length);
		return [...keep, ...extras.slice(-extraBudget)];
	}
	function isGiveawayCheckDue(log, now) {
		return notifyRuntime.shouldForceGiveawayCheck || !log.hasSeededGiveaways || log.lastGiveawayCheckAt === void 0 || now - log.lastGiveawayCheckAt >= GIVEAWAY_CHECK_MS;
	}
	async function collectNewGiveaways(log, now) {
		const shouldCheck = isGiveawayCheckDue(log, now);
		notifyRuntime.shouldForceGiveawayCheck = false;
		if (!shouldCheck) return [];
		const posts = await loadOfficialGiveaways();
		log.lastGiveawayCheckAt = now;
		if (posts.length === 0) return [];
		const postIds = posts.map((post) => post.id);
		if (!log.hasSeededGiveaways) {
			log.seenGiveawayIds = [...new Set([...log.seenGiveawayIds, ...postIds])];
			log.hasSeededGiveaways = true;
			return [];
		}
		const seen = new Set(log.seenGiveawayIds);
		const events = [];
		for (const post of posts) {
			if (seen.has(post.id)) continue;
			seen.add(post.id);
			if (post.isClaimed === true) continue;
			events.push({
				id: `giveaway:${post.id}`,
				kind: "giveaway",
				fireAt: now,
				title: "New giveaway",
				body: post.title,
				url: post.url
			});
		}
		log.seenGiveawayIds = pruneSeenIds([...seen], postIds, SEEN_GIVEAWAY_KEEP);
		return events;
	}
	function isSwapStillRelevant(event, source) {
		const best = source.result.best;
		const current = source.result.current;
		if (!best || isSameLoadout(best.artifacts, current?.artifacts)) return false;
		if (!event.artifactIds || event.artifactIds.length === 0) return true;
		const bestIds = new Set(best.artifacts.map((artifact) => artifact.instanceId));
		return event.artifactIds.some((id) => bestIds.has(id));
	}
	function isCommunityStillRelevant(source) {
		const community = source.siteState.communityEvent;
		if (!community || !canEarnCommunityEventArp(community)) return false;
		const pending = breakDownCommunityEventPending(community);
		return pending.waitingCommunityArp > 0 || pending.imminentArp > 0;
	}
	function isVaultStillRelevant(event, source) {
		return event.id.startsWith("vault-item:") || gameVaultOpensAtMs(source.siteState) !== void 0;
	}
	function shouldScheduleSwap(source) {
		return isAutoEquipEnabled(source.settings) || source.settings.browserNotifications && isKindEnabled(source, "swap");
	}
	function isEventStillRelevant(event, source) {
		if (event.kind === "swap") return shouldScheduleSwap(source) && isSwapStillRelevant(event, source);
		if (!source.settings.browserNotifications || !isKindEnabled(source, event.kind)) return false;
		return event.kind === "vault" ? isVaultStillRelevant(event, source) : event.kind !== "community" || isCommunityStillRelevant(source);
	}
	function mergeUpcomingIntoLog(log, upcoming, source, now) {
		const upcomingIds = new Set(upcoming.map((event) => event.id));
		for (const event of upcoming) log.scheduled[event.id] = event;
		for (const [id, event] of Object.entries(log.scheduled)) {
			if (upcomingIds.has(id)) continue;
			if (isEventStillRelevant(event, source)) {
				event.fireAt = Math.min(event.fireAt, now);
				continue;
			}
			Reflect.deleteProperty(log.scheduled, id);
		}
	}
	function didFireDueEvents(log, source, generation, now) {
		for (const [id, event] of Object.entries(log.scheduled)) {
			if (event.fireAt > now) continue;
			if (log.fired[id] !== void 0 || !isEventStillRelevant(event, source)) {
				Reflect.deleteProperty(log.scheduled, id);
				continue;
			}
			if (generation !== notifyRuntime.syncGeneration) return false;
			if (event.kind === "swap") triggerAutoEquipOnSwapDue(source);
			if (shouldShowNotifyForEvent(source, event.kind)) {
				if (didShowBrowserNotification({
					title: event.title,
					text: event.body,
					tag: event.id,
					url: event.url
				})) log.fired[id] = Date.now();
			} else if (event.kind === "swap") log.fired[id] = Date.now();
			Reflect.deleteProperty(log.scheduled, id);
		}
		return true;
	}
	function armTimers(log) {
		clearPendingTimers();
		const now = Date.now();
		for (const event of Object.values(log.scheduled)) {
			const delay = Math.max(0, event.fireAt - now);
			pendingTimers.set(event.id, setTimeout(() => {
				pendingTimers.delete(event.id);
				const source = notifyRuntime.lastSource;
				if (!source) return;
				syncBrowserNotifications(source);
			}, delay));
		}
	}
	function clearGiveawayPoll() {
		if (notifyRuntime.giveawayPollId === void 0) return;
		clearInterval(notifyRuntime.giveawayPollId);
		delete notifyRuntime.giveawayPollId;
	}
	function armGiveawayPoll() {
		if (notifyRuntime.giveawayPollId !== void 0) return;
		notifyRuntime.giveawayPollId = setInterval(() => {
			const source = notifyRuntime.lastSource;
			if (!source?.settings.browserNotifications || !isNotificationTypeEnabled(source.settings, "giveaways")) return;
			syncBrowserNotifications(source);
		}, GIVEAWAY_CHECK_MS);
	}
	function wakeScheduledNotifications() {
		const source = notifyRuntime.lastSource;
		if (!source || !source.settings.browserNotifications && !isAutoEquipEnabled(source.settings)) return;
		syncBrowserNotifications(source);
	}
	function bindWakeListeners() {
		if (notifyRuntime.didBindWake) return;
		notifyRuntime.didBindWake = true;
		document.addEventListener("visibilitychange", () => {
			if (document.visibilityState === "visible") wakeScheduledNotifications();
		});
		window.addEventListener("focus", wakeScheduledNotifications);
	}
	function sourceWithNotificationsOn(source) {
		return {
			...source,
			settings: {
				...source.settings,
				browserNotifications: true
			}
		};
	}
	async function syncBrowserNotifications(source) {
		notifyRuntime.syncGeneration += 1;
		const isNotifyOn = source.settings.browserNotifications;
		const isAutoEquipOn = isAutoEquipEnabled(source.settings);
		if (!isNotifyOn && !isAutoEquipOn) {
			clearPendingTimers();
			clearGiveawayPoll();
			return;
		}
		const generation = notifyRuntime.syncGeneration;
		bindWakeListeners();
		if (isNotifyOn) armGiveawayPoll();
		else clearGiveawayPoll();
		const now = Date.now();
		const log = await loadNotifyLog();
		if (generation !== notifyRuntime.syncGeneration) return;
		const upcoming = collectUpcomingEvents(source, now);
		if (isNotifyOn && isKindEnabled(source, "vault")) upcoming.push(...collectNewVaultItems(source, log, now));
		if (isNotifyOn && isKindEnabled(source, "giveaway")) upcoming.push(...await collectNewGiveaways(log, now));
		if (generation !== notifyRuntime.syncGeneration) return;
		mergeUpcomingIntoLog(log, upcoming, source, now);
		if (!didFireDueEvents(log, source, generation, now)) return;
		pruneFired(log, Date.now());
		await saveNotifyLog(log);
		if (generation !== notifyRuntime.syncGeneration) return;
		armTimers(log);
	}
	function scheduleBrowserNotifications(source) {
		notifyRuntime.lastSource = source;
		syncBrowserNotifications(source);
	}
	async function didGrantWebNotificationPermission() {
		if (typeof Notification === "undefined") return typeof _GM.notification === "function";
		if (Notification.permission === "granted") return true;
		if (Notification.permission === "denied") return false;
		return await Notification.requestPermission() === "granted";
	}
	async function didDisableBrowserNotifications() {
		clearPendingTimers();
		clearGiveawayPoll();
		await saveArtifactSettings({ browserNotifications: false });
		const previous = notifyRuntime.lastSource;
		if (previous) notifyRuntime.lastSource = {
			...previous,
			settings: {
				...previous.settings,
				browserNotifications: false
			}
		};
		return true;
	}
	async function didSetBrowserNotifications(isEnabled, source) {
		if (!isEnabled) return didDisableBrowserNotifications();
		if (!await didGrantWebNotificationPermission()) return false;
		if (!didShowBrowserNotification({
			title: NOTIFY_TITLE,
			text: "Notifications are on. Use the switches below to choose recommended swap, community, Game Vault, and new giveaways.",
			tag: "awa-toolkit-test",
			url: notifyUrlForKind("community")
		})) return false;
		await saveArtifactSettings({ browserNotifications: true });
		const nextSource = source ?? notifyRuntime.lastSource;
		if (nextSource) {
			notifyRuntime.lastSource = sourceWithNotificationsOn(nextSource);
			if (isNotificationTypeEnabled(nextSource.settings, "giveaways")) notifyRuntime.shouldForceGiveawayCheck = true;
			scheduleBrowserNotifications(notifyRuntime.lastSource);
		}
		return true;
	}
	async function saveNotificationType(key, isEnabled) {
		const notificationTypes = {
			...(await getArtifactSettings()).notificationTypes,
			[key]: isEnabled
		};
		await saveArtifactSettings({ notificationTypes });
		if (key === "giveaways" && isEnabled) notifyRuntime.shouldForceGiveawayCheck = true;
		const previous = notifyRuntime.lastSource;
		if (!previous) return;
		notifyRuntime.lastSource = {
			...previous,
			settings: {
				...previous.settings,
				notificationTypes
			}
		};
		scheduleBrowserNotifications(notifyRuntime.lastSource);
	}
	function resolveArpLogPath(event) {
		const days = event?.isLive ? ARP_LOG_LIVE_EVENT_DAYS : ARP_LOG_DEFAULT_DAYS;
		const now = new Date();
		const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1e3);
		const toExclusive = new Date(now.getTime() + 864e5);
		return `${ARP_LOG_PATH}?from=${utcDateString$1(from)}&to=${utcDateString$1(toExclusive)}&max=${ARP_LOG_MAX_ROWS}`;
	}
	function pathnameFromUrl(url, fallback) {
		try {
			return new URL(url, location.origin).pathname;
		} catch {
			return fallback;
		}
	}
	async function fetchDocument(path) {
		try {
			const response = await fetch(path, { headers: { Accept: "text/html" } });
			if (!response.ok) {
				console.warn("[Artifact Optimizer] Failed to fetch", path, response.status);
				return;
			}
			const html = await response.text();
			return {
				document: new DOMParser().parseFromString(html, "text/html"),
				url: response.url || path
			};
		} catch (error) {
			console.warn("[Artifact Optimizer] Fetch error for", path, error);
			return;
		}
	}
	function delay(ms) {
		return new Promise((resolve) => {
			setTimeout(resolve, ms);
		});
	}
	async function waitForCommunityEventHours(document_) {
		const started = Date.now();
		while (Date.now() - started < 4e3) {
			if (document_.querySelector("#personal-hours")?.textContent.trim()) break;
			await delay(250);
		}
	}
	async function settleIframePage(iframe, path) {
		const document_ = iframe.contentDocument ?? void 0;
		if (!document_) return;
		if (path.includes("/steam/community-event")) await waitForCommunityEventHours(document_);
		else if (path.includes("/battle-pass")) await waitForBattlePassUi(document_);
		else if (path.includes("/game-vault")) await waitForGameVaultUi(document_);
		else if (path.includes("/marketplace") && !path.includes("/game-vault")) await waitForMarketplaceFragmentsUi(document_);
		else await delay(400);
		return {
			document: document_,
			url: iframe.contentWindow?.location.href ?? path
		};
	}
	async function openPageDocument(path) {
		return new Promise((resolve) => {
			const iframe = document.createElement("iframe");
			iframe.setAttribute("aria-hidden", "true");
			iframe.style.cssText = "position:fixed;width:1px;height:1px;left:-9999px;top:0;opacity:0;pointer-events:none;border:0";
			const cleanup = () => {
				iframe.remove();
			};
			const timer = setTimeout(() => {
				cleanup();
				resolve(void 0);
			}, 15e3);
			iframe.addEventListener("load", () => {
				clearTimeout(timer);
				settleIframePage(iframe, path).then((page) => {
					cleanup();
					resolve(page);
				});
			});
			iframe.addEventListener("error", () => {
				clearTimeout(timer);
				cleanup();
				resolve(void 0);
			});
			document.body.append(iframe);
			iframe.src = path;
		});
	}
	async function waitForBattlePassUi(document_) {
		const started = Date.now();
		while (Date.now() - started < 5e3) {
			if (isBattlePassDocumentReady(document_)) {
				await waitForBattlePassClaimButtons(document_, {}, 4e3);
				return;
			}
			await delay(250);
		}
	}
	function hasPersonalHours(document_) {
		const domHours = document_.querySelector("#personal-hours")?.textContent.trim();
		if (domHours && /\d/.test(domHours)) return true;
		if (/Your Total Hours:\s*[\d.]+/i.test(documentBody(document_)?.textContent ?? "")) return true;
		const scripts = [...document_.querySelectorAll("script:not([src])")].map((script) => script.textContent).join("\n");
		return /personalPlaytime\s*=\s*\d+/i.test(scripts);
	}
	async function waitForGameVaultUi(document_) {
		const started = Date.now();
		while (Date.now() - started < 5e3) {
			if (isGameVaultDocumentReady(document_)) return;
			await delay(250);
		}
	}
	async function waitForMarketplaceFragmentsUi(document_) {
		const started = Date.now();
		while (Date.now() - started < 5e3) {
			if (hasMarketplaceFragmentPurchaseAttributes(document_)) return;
			await delay(250);
		}
	}
	function requiresIframeFallback(path, fetched) {
		if (path.includes("/artifacts") || path.includes("/user-artifacts-room")) return !documentBody(fetched)?.querySelector(":scope a.artifact-list-item.change-artifact-modal, :scope .slot img");
		if (path.includes("/arp-log")) return !isArpLogDocumentReady(fetched);
		if (path.includes("/battle-pass")) {
			if (!isBattlePassDocumentReady(fetched)) return true;
			return listBattlePassClaimButtons({ document: fetched }).length === 0;
		}
		if (path.includes("/game-vault")) return !isGameVaultMonthlyClaimUsedFromDocument(fetched);
		if (path.includes("/marketplace") && !path.includes("/game-vault")) return scrapeMarketplaceFragmentsFromDocument(fetched).length > 0 && !hasMarketplaceFragmentPurchaseAttributes(fetched);
		if (path.includes("/steam/community-event")) return !fetched.querySelector(".carousel-cell") || !hasPersonalHours(fetched);
		return /\/steam\/quests\/.+/.test(path) && !hasSteamPlayEligibilitySignal(fetched);
	}
	function pathPathname(path) {
		try {
			return new URL(path, "https://na.alienwarearena.com").pathname;
		} catch {
			return path.split("?", 1)[0] ?? path;
		}
	}
	function isLiveTwitchCapPage(path, current) {
		return path.includes("/steam/questsetup") && current.includes("/steam/questsetup") || path.includes("/rewards/terms") && current.includes("/rewards/terms") || path.includes("/faq-contact") && current.includes("/faq-contact");
	}
	async function loadLiveDocumentForPath(path) {
		const target = pathPathname(path);
		const current = location.pathname;
		if (path.includes("/battle-pass") && current.includes("/battle-pass")) {
			await waitForBattlePassDocument();
			return document;
		}
		if (path.includes("/game-vault") && current.includes("/game-vault")) {
			await waitForGameVaultDocument();
			return document;
		}
		if (path.includes("/marketplace") && !path.includes("/game-vault") && current.includes("/marketplace") && !current.includes("/game-vault")) {
			await waitForMarketplaceFragmentsDocument();
			return document;
		}
		if (path.includes("/arp-log") && current.includes("/arp-log")) {
			await waitForArpLogDocument();
			return document;
		}
		if (path.includes("/steam/community-event") && current.includes("/steam/community-event")) {
			await waitForCommunityEventDocument();
			return document;
		}
		if (/\/steam\/quests\/.+/.test(target) && current.includes(target)) {
			await waitForSteamQuestDetailDocument();
			return document;
		}
		return isLiveTwitchCapPage(path, current) ? document : void 0;
	}
	async function loadRemotePage(path) {
		const fetched = await fetchDocument(path);
		if (fetched?.document.querySelector("a.artifact-list-item, body")) return requiresIframeFallback(path, fetched.document) ? openPageDocument(path) : fetched;
		return openPageDocument(path);
	}
	async function loadRemoteDocument(path) {
		const live = await loadLiveDocumentForPath(path);
		if (live) return live;
		return (await loadRemotePage(path))?.document;
	}
	function isSnapshotFresh(snapshot) {
		if (!snapshot || snapshot.artifacts.length === 0 || !snapshot.slotLocks) return false;
		const scrapedAt = Date.parse(snapshot.scrapedAt);
		return !Number.isNaN(scrapedAt) && Date.now() - scrapedAt < STALE_MS;
	}
	function areSlotLocksFresh(snapshot) {
		if (!snapshot?.slotLocks) return false;
		return isScrapedWithin(snapshot.scrapedAt, SLOT_LOCK_STALE_MS);
	}
	function isCapsFresh(state, now = new Date()) {
		const capsAt = state?.capsScrapedAt;
		if (!state || !capsAt || !isScrapedWithin(capsAt, STALE_MS) || !isScrapedSinceUtcMidnight(capsAt, now)) return false;
		if (Object.values(state.caps).every((status) => status === "unknown")) return false;
		if (state.caps.steamQuests === "available" && (state.steamQuests?.quests.length ?? 0) === 0) return false;
		return true;
	}
	function shouldRescrapeBattlePass(state) {
		const advertised = battlePassPathFromDocument(document);
		const stored = battlePassControlCenterPath(state?.battlePass?.url);
		if (advertised && advertised !== stored) return true;
		const bp = state?.battlePass;
		if (!bp || typeof bp.readyToClaimArp !== "number") return true;
		if (isBattlePassVisitNewerThanScrape(bp)) return true;
		if (bp.needsStart === true) return true;
		const scrapedAt = Date.parse(bp.scrapedAt);
		if (Number.isNaN(scrapedAt)) return true;
		const ageMs = Date.now() - scrapedAt;
		if (bp.readyToClaim > 0) return ageMs > BATTLE_PASS_PENDING_STALE_MS;
		return ageMs > BATTLE_PASS_STALE_MS;
	}
	async function refreshBattlePassOnly(next, path) {
		if (!path) return;
		const battleDocument = await loadRemoteDocument(path);
		if (!battleDocument) return;
		const battlePass = scrapeBattlePassFromDocument(battleDocument, path);
		if (battlePass) next.battlePass = mergeBattlePassScrape(battlePass, next.battlePass);
	}
	async function refreshGameVaultOnly(next) {
		const [vaultDocument, fragmentsDocument] = await Promise.all([loadRemoteDocument(GAME_VAULT_PATH), loadRemoteDocument(MARKETPLACE_FRAGMENTS_PATH)]);
		if (vaultDocument) applyGameVaultDocument(next, vaultDocument);
		if (fragmentsDocument) applyMarketplaceFragmentsDocument(next, fragmentsDocument);
	}
	async function refreshPartialSitePages(next, options) {
		if (options.requiresBattlePassRefresh) await refreshBattlePassOnly(next, options.battlePassPath);
		if (options.requiresEventRefresh) await refreshStaleLiveEvent(next);
		if (options.requiresSteamEligibility) await enrichSteamQuestEligibility(next, { force: options.isForce });
		if (options.isForce) await refreshGameVaultOnly(next);
	}
	function isScrapedWithin(scrapedAt, maxAgeMs) {
		if (!scrapedAt) return false;
		const at = Date.parse(scrapedAt);
		return !Number.isNaN(at) && Date.now() - at < maxAgeMs;
	}
	function utcDayStartMs(now = new Date()) {
		return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
	}
	function isScrapedSinceUtcMidnight(scrapedAt, now = new Date()) {
		if (!scrapedAt) return false;
		const at = Date.parse(scrapedAt);
		return !Number.isNaN(at) && at >= utcDayStartMs(now);
	}
	function isArpLogFresh(state) {
		const now = new Date();
		const arpLog = state?.arpLog;
		if (!arpLog || arpLog.recent.length === 0) return false;
		const scrapedAt = arpLog.scrapedAt;
		if (!isScrapedWithin(scrapedAt, ARP_LOG_STALE_MS) || !isScrapedSinceUtcMidnight(scrapedAt, now)) return false;
		return Date.parse(scrapedAt) >= lastDiscordPollPostAt(now).getTime();
	}
	function isCommunityEventFresh(state) {
		const now = new Date();
		const event = state?.communityEvent;
		if (!event?.isLive) return state?.caps.steamCommunityEvent !== "available" && isCapsFresh(state, now);
		if (event.milestones.length === 0) return false;
		const ttl = event.pendingArp > 0 ? COMMUNITY_EVENT_PENDING_STALE_MS : STALE_MS;
		if (!isScrapedWithin(event.scrapedAt, ttl)) return false;
		return isScrapedSinceUtcMidnight(event.scrapedAt, now);
	}
	async function persistShowroomSnapshot(loaded, showroomPath, existing) {
		const snapshot = scrapeShowroomFromDocument(loaded.document, pathnameFromUrl(loaded.url, showroomPath));
		if (snapshot.artifacts.length > 0) {
			await saveSnapshot(snapshot);
			await syncSlotLocksFromScrape(snapshot.slotLocks ?? {});
			console.info("[Artifact Optimizer] Showroom locks", snapshot.slotLocks, "equipped", snapshot.artifacts.filter((artifact) => artifact.equippedPosition !== void 0).map((artifact) => ({
				slot: artifact.equippedPosition,
				name: artifact.displayName,
				locked: artifact.slotLocked === true
			})));
			return snapshot;
		}
		if (existing?.slotLocks) await syncSlotLocksFromScrape(existing.slotLocks);
		return existing;
	}
	async function scrapeShowroomAfterLockNudge(showroomPath, existing, options) {
		let inventory = existing;
		if (!inventory?.artifacts.length) {
			const prelim = await loadRemotePage(showroomPath);
			if (prelim) inventory = scrapeShowroomFromDocument(prelim.document, pathnameFromUrl(prelim.url, showroomPath));
		}
		const settings = await getArtifactSettings();
		if (options?.shouldNudge !== false && areAccountActionsEnabled(settings) && areAllLockedSlotsElapsed(settings, inventory?.slotLocks ?? existing?.slotLocks) && Boolean(inventory?.artifacts.length) && inventory?.artifacts.length) {
			const target = pickStuckLockNudgeTarget(inventory.artifacts);
			const nudged = await nudgeStuckSlotLocks(inventory.artifacts);
			if (target && nudged?.ok) showAoToast(`Auto-unstick: upgraded ${target.displayName}`);
			else if (nudged && !nudged.ok) console.warn("[Artifact Optimizer] Auto-unstick failed", nudged);
			else if (!target) console.info("[Artifact Optimizer] Auto-unstick skipped — no maxed 0-frag artifact");
		}
		const loaded = await loadRemotePage(showroomPath);
		if (!loaded) {
			if (existing?.slotLocks) await syncSlotLocksFromScrape(existing.slotLocks);
			return existing;
		}
		return persistShowroomSnapshot(loaded, showroomPath, existing);
	}
	function hasSnapshotLoadout(snapshot, applied) {
		return applied.every((target) => snapshot.artifacts.some((artifact) => artifact.instanceId === target.artifactId && artifact.equippedPosition === target.position));
	}
	async function fetchShowroomSnapshot() {
		const showroomPath = resolveShowroomUrl((await loadSnapshot())?.username);
		const loaded = await loadRemotePage(showroomPath);
		if (!loaded) return;
		const snapshot = scrapeShowroomFromDocument(loaded.document, pathnameFromUrl(loaded.url, showroomPath));
		if (snapshot.artifacts.length === 0) return;
		return snapshot;
	}
	async function persistConfirmedShowroomSnapshot(snapshot) {
		await saveSnapshot(snapshot);
		await syncSlotLocksFromScrape(snapshot.slotLocks ?? {});
	}
	async function invalidateSnapshotFreshness() {
		const snapshot = await loadSnapshot();
		if (!snapshot) return;
		await saveSnapshot({
			...snapshot,
			scrapedAt: new Date(0).toISOString()
		});
	}
	function equippedSignature(snapshot) {
		const equipped = snapshot.artifacts.filter((artifact) => artifact.equippedPosition !== void 0).map((artifact) => `${artifact.instanceId}:${artifact.equippedPosition}:${artifact.slotLocked === true ? "1" : "0"}`).toSorted((left, right) => left.localeCompare(right));
		const locks = [
			1,
			2,
			3
		].map((position) => snapshot.slotLocks?.[position] === true ? "1" : "0").join("");
		return `${equipped.join(",")}|${locks}`;
	}
	async function resyncShowroomSnapshot() {
		const previous = await loadSnapshot();
		const previousSig = previous ? equippedSignature(previous) : "";
		let snapshot = await fetchShowroomSnapshot();
		if (snapshot && equippedSignature(snapshot) === previousSig) {
			await delay(EQUIP_CONFIRM_RETRY_MS);
			snapshot = await fetchShowroomSnapshot() ?? snapshot;
		}
		if (!snapshot) {
			await invalidateSnapshotFreshness();
			return {
				snapshot: void 0,
				didChange: false
			};
		}
		const didChange = equippedSignature(snapshot) !== previousSig;
		if (didChange) await persistConfirmedShowroomSnapshot(snapshot);
		else await invalidateSnapshotFreshness();
		return {
			snapshot,
			didChange
		};
	}
	async function confirmShowroomLoadout(applied) {
		if (applied.length === 0) return;
		const didConfirm = async () => {
			const snapshot = await fetchShowroomSnapshot();
			if (!snapshot || !hasSnapshotLoadout(snapshot, applied)) return false;
			await persistConfirmedShowroomSnapshot(snapshot);
			return true;
		};
		if (await didConfirm()) return;
		await delay(EQUIP_CONFIRM_RETRY_MS);
		if (await didConfirm()) return;
		await invalidateSnapshotFreshness();
	}
	async function ensureArtifactSnapshot(options = {}) {
		const existing = await loadSnapshot();
		const isWantsForce = options.force === true;
		const settings = await getArtifactSettings();
		const isElapsedLock = hasElapsedShowroomLock(settings, existing?.slotLocks);
		const shouldNudgeStuckLocks = areAllLockedSlotsElapsed(settings, existing?.slotLocks);
		if (!isWantsForce && !isElapsedLock && isSnapshotFresh(existing) && areSlotLocksFresh(existing)) return existing;
		const showroomPath = resolveShowroomUrl(existing?.username);
		if (isWantsForce || isElapsedLock) return scrapeShowroomAfterLockNudge(showroomPath, existing, { shouldNudge: shouldNudgeStuckLocks });
		const loaded = await loadRemotePage(showroomPath);
		if (!loaded) {
			if (existing?.slotLocks) await syncSlotLocksFromScrape(existing.slotLocks);
			return existing;
		}
		const snapshot = await persistShowroomSnapshot(loaded, showroomPath, existing);
		if (snapshot) return snapshot;
		if (existing?.slotLocks) await syncSlotLocksFromScrape(existing.slotLocks);
		return existing;
	}
	function markCommunityEventUnavailable(next) {
		next.caps.steamCommunityEvent = "capped";
		if (next.communityEvent) next.communityEvent = markCommunityEventEnded(next.communityEvent);
	}
	function cachedLiveCommunityEvent(next, banner) {
		return {
			...adoptLiveCommunityEventBanner(next.communityEvent, banner),
			scrapedAt: new Date().toISOString(),
			...banner.title && { title: banner.title }
		};
	}
	async function refreshLiveCommunityEvent(next, controlDocument) {
		const banner = controlDocument ? scrapeLiveCommunityEventBanner(controlDocument) : void 0;
		if (!banner) {
			if (controlDocument === document && !isControlCenterDocumentReady(document)) return;
			markCommunityEventUnavailable(next);
			return;
		}
		const eventDocument = await loadRemoteDocument(banner.url);
		if (!eventDocument) {
			next.caps.steamCommunityEvent = "available";
			next.communityEvent = cachedLiveCommunityEvent(next, banner);
			return;
		}
		const scraped = scrapeCommunityEventFromDocument(eventDocument, banner.url);
		if (banner.title && !scraped.title) {
			const cleaned = banner.title.replaceAll(/\bLIVE\b/gi, "").replace(/Event:\s*[\d./\s-]+/i, "").replaceAll(/\s+/g, " ").trim();
			if (cleaned) scraped.title = cleaned;
		}
		next.communityEvent = mergeCommunityEventScrape(scraped, next.communityEvent, { source: "remote" });
		next.caps.steamCommunityEvent = next.communityEvent.isLive ? "available" : "capped";
	}
	function applyWatchTwitchProgress(next, document_) {
		const twitch = scrapeWatchTwitchProgressFromDocument(document_, next.watchTwitch);
		if (twitch) next.watchTwitch = twitch;
	}
	async function enrichSteamQuestRow(quest, options = {}) {
		if (!shouldFetchSteamQuestEligibility(quest, options) || !quest.href) return quest;
		const questDocument = await loadRemoteDocument(quest.href);
		if (!questDocument) return quest;
		const eligibility = scrapeSteamPlayEligibilityFromDocument(questDocument, { href: quest.href });
		const steamAppId = scrapeSteamAppIdFromDocument(questDocument) ?? quest.steamAppId;
		const nextQuest = {
			...quest,
			eligibility: eligibility === "unknown" ? quest.eligibility : eligibility
		};
		if (eligibility !== "unknown") nextQuest.eligibilityCheckedAt = new Date().toISOString();
		if (steamAppId !== void 0) nextQuest.steamAppId = steamAppId;
		return nextQuest;
	}
	async function enrichSteamQuestEligibility(next, options = {}) {
		const quests = next.steamQuests?.quests;
		if (!quests || quests.length === 0) return;
		const updated = await Promise.all(quests.map((quest) => enrichSteamQuestRow(quest, options)));
		next.steamQuests = {
			scrapedAt: new Date().toISOString(),
			quests: updated
		};
		const cap = steamQuestsCapFromRows(updated);
		if (cap) next.caps.steamQuests = cap;
	}
	function isLiveControlCenterPage() {
		let path = location.pathname;
		while (path.endsWith("/") && path.length > 1) path = path.slice(0, -1);
		return path.endsWith("/control-center");
	}
	async function loadControlCenterDocument() {
		if (!isLiveControlCenterPage()) return loadRemoteDocument(CONTROL_CENTER_PATH);
		if (isControlCenterActivityReady(document)) return document;
		await waitForControlCenterDocument();
		return isControlCenterDocumentReady(document) ? document : loadRemoteDocument(CONTROL_CENTER_PATH);
	}
	function applyControlCenterDocument(next, controlDocument) {
		const userArpTier = scrapeUserArpTierFromDocument(controlDocument);
		if (userArpTier !== void 0) next.userArpTier = userArpTier;
		applyRedeemableArpFromDocument(next, controlDocument);
		Object.assign(next.caps, scrapeControlCenterCapsFromDocument(controlDocument));
		applySteamQuestsFromDocument(next, controlDocument);
		applyDailyQuestsFromDocument(next, controlDocument);
		applyWatchTwitchProgress(next, controlDocument);
		applyBattlePassEndFromDocument(next, controlDocument);
		applyBattlePassStartHintFromDocument(next, controlDocument);
		next.capsScrapedAt = new Date().toISOString();
	}
	async function applyRemoteBattlePass(next, battlePassPath, controlDocument, battleDocument) {
		const resolved = newerBattlePassPath(battlePassPath, controlDocument) ?? battlePassPath;
		const document_ = resolved && resolved !== battlePassPath ? await loadRemoteDocument(resolved) : battleDocument;
		if (!document_ || !resolved) return;
		const battlePass = scrapeBattlePassFromDocument(document_, resolved);
		if (battlePass) next.battlePass = mergeBattlePassScrape(battlePass, next.battlePass);
	}
	async function refreshActivityPages(next, battlePassPath, options = {}) {
		const [controlDocument, questDocument, battleDocument, vaultDocument, fragmentsDocument] = await Promise.all([
			loadControlCenterDocument(),
			loadRemoteDocument(QUEST_SETUP_PATH),
			battlePassPath ? loadRemoteDocument(battlePassPath) : Promise.resolve(void 0),
			loadRemoteDocument(GAME_VAULT_PATH),
			loadRemoteDocument(MARKETPLACE_FRAGMENTS_PATH)
		]);
		if (controlDocument) applyControlCenterDocument(next, controlDocument);
		if (questDocument) applyWatchTwitchProgress(next, questDocument);
		await applyRemoteBattlePass(next, battlePassPath, controlDocument, battleDocument);
		if (vaultDocument) applyGameVaultDocument(next, vaultDocument);
		if (fragmentsDocument) applyMarketplaceFragmentsDocument(next, fragmentsDocument);
		await Promise.all([controlDocument ? refreshLiveCommunityEvent(next, controlDocument) : Promise.resolve(), enrichSteamQuestEligibility(next, { force: options.force === true })]);
	}
	function applyArpLogReconciliation(next) {
		next.caps = applyArpLogActivityCaps(next.caps, next.arpLog);
		if (!next.communityEvent) return;
		next.communityEvent = reconcileCommunityEventWithArpLog(next.communityEvent, next.arpLog);
	}
	function reconcileCachedSiteState(existing) {
		const next = {
			...existing,
			caps: { ...existing.caps }
		};
		applyArpLogReconciliation(next);
		return next;
	}
	async function refreshStaleLiveEvent(next) {
		const event = next.communityEvent;
		if (!event?.isLive) return;
		const eventDocument = await loadRemoteDocument(event.url);
		if (!eventDocument) return;
		next.communityEvent = mergeCommunityEventScrape(scrapeCommunityEventFromDocument(eventDocument, event.url), event, { source: "remote" });
		next.caps.steamCommunityEvent = next.communityEvent.isLive ? "available" : "capped";
	}
	async function refreshArpLog(next, existing, options) {
		const arpDocument = await loadRemoteDocument(resolveArpLogPath(next.communityEvent ?? existing.communityEvent));
		if (arpDocument) next.arpLog = mergeArpLogScrape(scrapeArpLogFromDocument(arpDocument), next.arpLog ?? existing.arpLog);
		const communityEvent = next.communityEvent;
		if (!options.refreshLiveEventAfter || !communityEvent?.isLive) return;
		const eventDocument = await loadRemoteDocument(communityEvent.url);
		if (!eventDocument) return;
		next.communityEvent = mergeCommunityEventScrape(scrapeCommunityEventFromDocument(eventDocument, communityEvent.url), communityEvent, { source: "remote" });
	}
	function requiresRemoteSnapshotHydrate(snapshot) {
		return !isSnapshotFresh(snapshot) || !areSlotLocksFresh(snapshot);
	}
	function requiresRemoteSiteHydrate(state, options = {}) {
		return !state || options.force === true || !isCapsFresh(state) || shouldRescrapeBattlePass(state) || !isArpLogFresh(state) || shouldRefreshCommunityEventArpLog(state) || !isCommunityEventFresh(state) || requiresSteamQuestEligibilityFetch(state);
	}
	function shouldRefreshCommunityEventArpLog(state) {
		const event = state.communityEvent;
		if (!event?.isLive || event.pendingArp <= 0) return false;
		const received = sumCommunityEventRewardsFromArpLog(state.arpLog);
		if (received <= 0) return true;
		return event.awardedArp > 0 && received < event.awardedArp;
	}
	async function ensureSiteState(options = {}) {
		const existing = await loadSiteState() ?? emptySiteState();
		const isForce = options.force === true;
		const battlePassPath = await discoverBattlePassPath({
			knownUrl: existing.battlePass?.url,
			force: isForce
		});
		const hasBattlePassSeasonChanged = battlePassPath !== void 0 && battlePassPath !== battlePassControlCenterPath(existing.battlePass?.url);
		const isForceCaps = isForce && !isScrapedWithin(existing.capsScrapedAt, FORCE_REFRESH_COOLDOWN_MS);
		const isForceArpLog = isForce;
		const isForceEvent = isForce && !isScrapedWithin(existing.communityEvent?.scrapedAt, FORCE_REFRESH_COOLDOWN_MS);
		const requiresCapsRefresh = isForceCaps || !isCapsFresh(existing);
		const requiresBattlePassRefresh = isForce || requiresCapsRefresh || hasBattlePassSeasonChanged || shouldRescrapeBattlePass(existing);
		const requiresArpLogRefresh = isForceArpLog || !isArpLogFresh(existing) || shouldRefreshCommunityEventArpLog(existing);
		const requiresEventRefresh = isForceEvent || !isCommunityEventFresh(existing);
		const requiresSteamEligibility = isForceCaps || requiresSteamQuestEligibilityFetch(existing, { force: isForceCaps });
		if (!requiresCapsRefresh && !requiresBattlePassRefresh && !requiresArpLogRefresh && !requiresEventRefresh && !requiresSteamEligibility) {
			const next = reconcileCachedSiteState(existing);
			await applyAsceCommunityHours(next);
			await applySteamFreeToPlayResolution(next);
			await saveSiteState(next);
			return next;
		}
		const next = {
			...existing,
			caps: { ...existing.caps }
		};
		if (requiresCapsRefresh) await refreshActivityPages(next, battlePassPath, { force: isForceCaps });
		else await refreshPartialSitePages(next, {
			isForce,
			battlePassPath,
			requiresBattlePassRefresh,
			requiresEventRefresh,
			requiresSteamEligibility
		});
		if (requiresArpLogRefresh) await refreshArpLog(next, existing, { refreshLiveEventAfter: !requiresCapsRefresh && !requiresEventRefresh });
		applyArpLogReconciliation(next);
		await applySteamFreeToPlayResolution(next);
		await applyAsceCommunityHours(next);
		await saveSiteState(next);
		return next;
	}
	async function persistBattlePassAfterClaim(options) {
		const state = await refreshSiteStateFromPage();
		const battlePass = state.battlePass;
		if (battlePass && options.claimed > 0 && !location.pathname.includes("/battle-pass")) {
			if (options.shouldSkipArpBoosts) {
				const leftover = (battlePass.readyClaims ?? []).filter((claim) => claim.isArp);
				const next = {
					...battlePass,
					readyToClaim: leftover.length,
					readyToClaimArp: leftover.length
				};
				if (leftover.length > 0) next.readyClaims = leftover;
				else delete next.readyClaims;
				state.battlePass = next;
			} else if (options.remaining === 0) {
				const next = {
					...battlePass,
					readyToClaim: 0,
					readyToClaimArp: 0
				};
				delete next.readyClaims;
				state.battlePass = next;
			} else state.battlePass = {
				...battlePass,
				readyToClaim: Math.max(0, battlePass.readyToClaim - options.claimed)
			};
		}
		await saveSiteState(state);
	}
	async function runBattlePassClaims(options) {
		const shouldSkipArpBoosts = options.shouldSkipArpBoosts;
		showAoToast(shouldSkipArpBoosts ? "Claiming Battle Pass rewards (leaving ARP Boosts)…" : "Claiming Battle Pass rewards…");
		const siteState = await loadSiteState();
		const readyClaims = siteState?.battlePass?.readyClaims;
		const { claimed, remaining, needsBattlePassPage } = await claimAllBattlePassRewards({
			shouldSkipArpBoosts,
			...readyClaims && { readyClaims },
			...siteState?.battlePass?.url && { battlePassPath: siteState.battlePass.url }
		});
		if (needsBattlePassPage === true) {
			showAoToast("Opening Battle Pass to claim…");
			sessionStorage.setItem(BP_CLAIM_ALL_PENDING_KEY, shouldSkipArpBoosts ? BP_CLAIM_SKIP_ARP_VALUE : "1");
			const path = (await loadSiteState())?.battlePass?.url ?? await discoverBattlePassPath({ knownUrl: siteState?.battlePass?.url });
			if (!path) {
				sessionStorage.removeItem(BP_CLAIM_ALL_PENDING_KEY);
				await showAoAlert("Could not find the current Battle Pass.");
				return;
			}
			location.assign(path);
			return;
		}
		try {
			await persistBattlePassAfterClaim({
				claimed,
				remaining,
				shouldSkipArpBoosts
			});
		} catch (error) {
			console.error("[AWA Toolkit] Failed to refresh Battle Pass after claim", error);
		}
		if (claimed === 0) {
			await showAoAlert("Could not claim any Battle Pass rewards.");
			return;
		}
		if (remaining > 0) {
			await showAoAlert(`Claimed ${claimed}. ${remaining} still showing CLAIM — try Claim all again.`);
			return;
		}
		if (shouldSkipArpBoosts) {
			showAoToast(`Claimed ${claimed} Battle Pass reward(s). ARP Boosts were left for All-ARP%.`);
			return;
		}
		showAoToast(`Claimed ${claimed} Battle Pass reward(s).`);
	}
	async function handleClaimAllBattlePass(options = {}) {
		if (!await didAllowAccountActions()) return;
		const isOnBattlePassPage = location.pathname.includes("/battle-pass");
		const liveAll = isOnBattlePassPage ? listBattlePassClaimButtons().length : 0;
		const liveNonArp = isOnBattlePassPage ? listBattlePassClaimButtons({
			document,
			shouldSkipArpBoosts: true
		}).length : 0;
		const battlePass = (await loadSiteState())?.battlePass;
		const ready = liveAll > 0 ? liveAll : battlePass?.readyToClaim ?? 0;
		const arp = battlePassClaimableArp(battlePass);
		const nonArp = liveNonArp > 0 ? liveNonArp : battlePassReadyNonArp(battlePass);
		const shouldSkipArpBoosts = options.shouldSkipArpBoosts === true && arp > 0;
		if ((shouldSkipArpBoosts ? nonArp : ready) <= 0) {
			await showAoAlert("No Battle Pass rewards are ready to claim.");
			return;
		}
		const arpBoostLabel = arp === 1 ? "ARP Boost" : "ARP Boosts";
		const arpBoostPart = arp > 0 ? ` (${arp} ${arpBoostLabel})` : "";
		if (!await didConfirmAoDialog(shouldSkipArpBoosts ? `Claim ${nonArp} Battle Pass reward(s) now, and leave ${arp} ${arpBoostLabel} until All-ARP% is equipped?` : `Claim all ${ready} ready Battle Pass reward(s)${arpBoostPart}?`, {
			title: "Claim Battle Pass",
			confirmLabel: shouldSkipArpBoosts ? "Claim (skip ARP)" : "Claim all"
		})) return;
		await runBattlePassClaims({ shouldSkipArpBoosts });
	}
	async function consumePendingBattlePassClaimAll() {
		const pending = sessionStorage.getItem(BP_CLAIM_ALL_PENDING_KEY);
		if (pending !== "1" && pending !== BP_CLAIM_SKIP_ARP_VALUE) return;
		if (!areAccountActionsEnabled(await getArtifactSettings())) {
			sessionStorage.removeItem(BP_CLAIM_ALL_PENDING_KEY);
			showAoToast("Account actions are off. Enable them in the full panel.");
			return;
		}
		sessionStorage.removeItem(BP_CLAIM_ALL_PENDING_KEY);
		await waitForBattlePassDocument();
		await runBattlePassClaims({ shouldSkipArpBoosts: pending === BP_CLAIM_SKIP_ARP_VALUE });
	}
	async function handleStartBattlePass() {
		if (!await didAllowAccountActions()) return;
		const battlePass = (await loadSiteState())?.battlePass;
		if (battlePass?.needsStart !== true && !location.pathname.includes("/battle-pass")) {
			await showAoAlert("Battle Pass is already started (or not detected yet).");
			return;
		}
		if (!await didConfirmAoDialog("Start the Battle Pass now? ARP only progresses the season after Start.", {
			title: "Start Battle Pass",
			confirmLabel: "Start"
		})) return;
		showAoToast("Starting Battle Pass…");
		const result = await startBattlePassEnrollment({
			...battlePass?.url && { battlePassPath: battlePass.url },
			...battlePass?.startTarget && { startTarget: battlePass.startTarget }
		});
		if (!result.started) {
			await showAoAlert(result.error ?? "Could not start Battle Pass.");
			return;
		}
		const next = await loadSiteState() ?? emptySiteState();
		if (result.battlePass) next.battlePass = result.battlePass;
		else if (next.battlePass) {
			delete next.battlePass.needsStart;
			delete next.battlePass.startTarget;
		}
		await saveSiteState(next);
		showAoToast("Battle Pass started.");
		await reloadOptimizerFromCache();
	}
	function bindClaimAllButtons(root) {
		for (const button of root.querySelectorAll(".ao-claim-btn")) button.addEventListener("click", () => {
			handleClaimAllBattlePass({ shouldSkipArpBoosts: button.dataset.skipArp === "1" });
		});
		for (const button of root.querySelectorAll(".ao-start-bp-btn")) button.addEventListener("click", () => {
			handleStartBattlePass();
		});
	}
	function isControlCenterPage() {
		let path = location.pathname;
		while (path.endsWith("/") && path.length > 1) path = path.slice(0, -1);
		return path.endsWith("/control-center");
	}
	function isSiteStatePage() {
		const path = location.pathname;
		return path.includes("/control-center") || path.includes("/marketplace") || path.includes("/game-vault") || path.includes("/battle-pass") || path.includes("/arp-log") || path.includes("/steam/community-event") || /\/steam\/quests\/.+/.test(path) || path.includes("/steam/questsetup") || path.includes("/rewards/terms") || path.includes("/faq-contact");
	}
	async function snapshotAfterElapsedShowroomLock(snapshot, settings, options) {
		if (options.shouldForceSite || !options.isRemote || !isArtifactsShowroomPage() || !hasElapsedShowroomLock(settings, snapshot?.slotLocks)) return {
			snapshot,
			settings
		};
		const nextSnapshot = await ensureArtifactSnapshot({ force: true }) ?? snapshot;
		if (nextSnapshot?.slotLocks) await syncSlotLocksFromScrape(nextSnapshot.slotLocks);
		return {
			snapshot: nextSnapshot,
			settings: await getArtifactSettings()
		};
	}
	function hasGmStorage() {
		const gm = Reflect.get(globalThis, "GM");
		return typeof gm === "object" && gm !== null && "getValue" in gm && typeof gm.getValue === "function";
	}
	function assertGmStorage() {
		if (!hasGmStorage()) throw new TypeError("GM storage is unavailable. For pnpm run dev, install the userscript served at http://localhost:3000 (named server:AWA Toolkit). A custom stub that only @requires that file does not get @grant, so recommendations never load.");
	}
	async function gatherAchievements(options) {
		if (!options.settings.achievementsEnabled) return;
		if (isAchievementsPage()) {
			await waitForAchievementsDocument();
			let achievements = scrapeAchievementsFromDocument(document, options.username === void 0 ? {} : { username: options.username });
			achievements = await saveAchievementSnapshot(achievements);
			achievements = await runAchievementAutomations(achievements, options.achievementSettings, { isForce: options.shouldForceSite });
			return saveAchievementSnapshot(achievements);
		}
		const cached = await loadAchievementSnapshot();
		const isNeedsFetch = options.isRemote || options.shouldForceSite || requiresAchievementHydrate(cached, true, options.shouldForceSite);
		const isNeedsAutomations = options.achievementSettings.runAutomatically && cached !== void 0;
		if (isNeedsFetch || isNeedsAutomations) {
			const ensureOptions = {
				force: options.shouldForceSite || !cached || Object.keys(cached.items).length === 0,
				isUserRefresh: options.shouldForceSite
			};
			if (options.username !== void 0) ensureOptions.username = options.username;
			return ensureAchievementSnapshot(ensureOptions);
		}
		return cached;
	}
	async function gatherData(options) {
		assertGmStorage();
		const isRemote = options?.remote ?? true;
		const shouldForceSite = options?.forceSite === true;
		let snapshotPromise;
		if (!shouldForceSite && isArtifactsShowroomPage()) snapshotPromise = scrapeAndPersist();
		else if (isRemote || isArtifactsShowroomPage()) snapshotPromise = ensureArtifactSnapshot({ force: shouldForceSite });
		else snapshotPromise = loadSnapshot();
		const siteStatePromise = isRemote ? ensureSiteState({ force: shouldForceSite }) : loadSiteState();
		const [loadedSnapshot, loadedState] = await Promise.all([snapshotPromise, siteStatePromise]);
		if (loadedSnapshot?.slotLocks) await syncSlotLocksFromScrape(loadedSnapshot.slotLocks);
		const afterLocks = await snapshotAfterElapsedShowroomLock(loadedSnapshot, await getArtifactSettings(), {
			isRemote,
			shouldForceSite
		});
		const snapshot = afterLocks.snapshot;
		const settings = afterLocks.settings;
		const achievementSettings = await getAchievementSettings();
		const achievements = await gatherAchievements({
			isRemote,
			shouldForceSite,
			username: readPageUsername() ?? snapshot?.username,
			settings,
			achievementSettings
		});
		const achievementCooldowns = await loadAutomationCooldowns();
		let siteState = loadedState ?? emptySiteState();
		if (isSiteStatePage()) {
			if (isRemote) siteState = await refreshSiteStateFromPage();
			else applyLiveDocumentToSiteState(siteState, { skipUnsettledBattlePass: location.pathname.includes("/battle-pass") });
		}
		await applyAsceCommunityHours(siteState);
		if (isSiteStatePage()) await saveSiteState(siteState);
		const asceUpdatedAt = await peekAsceLastUpdatedAt();
		const emptySnapshot = {
			scrapedAt: new Date(0).toISOString(),
			username: void 0,
			fragments: settings.manualFragments ?? 0,
			artifacts: []
		};
		const nowMs = Date.now();
		const result = optimize(buildContext(snapshot ?? emptySnapshot, settings, siteState, nowMs));
		return rememberGathered({
			snapshot,
			settings,
			siteState,
			result,
			nowMs,
			...asceUpdatedAt !== void 0 && { asceUpdatedAt },
			achievements,
			achievementSettings,
			achievementCooldowns
		}, { scheduleAutoEquip: options?.scheduleAutoEquip === true });
	}
	function armAutoEquipFromPaintedGather(data) {
		Promise.resolve().then(() => (init_debugTrace_BkCxnYrb(), debugTrace_BkCxnYrb_exports)).then(({ debugActionTrace }) => {
			debugActionTrace("arm auto-equip from painted gather", {
				scrapedAt: data.snapshot?.scrapedAt,
				nowMs: data.nowMs,
				autoEquipEnabled: data.settings.allowAccountActions && data.settings.autoEquipArtifacts,
				currentPct: data.result.current?.allArpPct,
				bestPct: data.result.best?.allArpPct,
				allArpPct: data.result.allArpLoadout?.allArpPct
			});
		});
		Promise.resolve().then(() => (init_autoEquip_B1hCYALD(), autoEquip_B1hCYALD_exports)).then((autoEquip) => {
			autoEquip.scheduleAutoEquip(data);
		});
	}
	function rememberGathered(data, options = {}) {
		attachLoadoutDisplayOrder(data.result, data.settings);
		gatheredCache.current = data;
		scheduleBrowserNotifications(data);
		if (options.scheduleAutoEquip === true) armAutoEquipFromPaintedGather(data);
		return data;
	}
	async function warmNotificationSchedule() {
		if (!hasGmStorage() || gatheredCache.current) return;
		try {
			const settings = await getArtifactSettings();
			const isAutoEquipOn = settings.allowAccountActions && settings.autoEquipArtifacts;
			if (!isAutoEquipOn && !settings.browserNotifications) return;
			const cached = await gatherData({ remote: false });
			if (!isAutoEquipOn) return;
			if (requiresBackgroundHydrate(cached) || await requiresSeasonChangeHydrate(cached.siteState)) {
				armAutoEquipFromPaintedGather(await hydrateGatheredData());
				return;
			}
			armAutoEquipFromPaintedGather(cached);
		} catch {}
	}
	function snapshotForOptimize(data) {
		return data.snapshot ?? {
			scrapedAt: new Date(0).toISOString(),
			username: void 0,
			fragments: data.settings.manualFragments ?? 0,
			artifacts: []
		};
	}
	function requiresAsceHydrate(state) {
		const event = state.communityEvent;
		if (event?.isLive !== true) return false;
		const isHoursPastCap = event.communityHours !== void 0 && event.communityHoursCap !== void 0 && event.communityHours > event.communityHoursCap;
		return event.communityHoursSource !== "asce" || hasPendingAsceRefresh() || isHoursPastCap;
	}
	function requiresBackgroundHydrate(data, options = {}) {
		if (options.force || hasElapsedShowroomLock(data.settings, data.snapshot?.slotLocks)) return true;
		if (!isArtifactsShowroomPage() && requiresRemoteSnapshotHydrate(data.snapshot)) return true;
		return requiresRemoteSiteHydrate(data.siteState) || requiresSteamFreeHydrate(data.siteState) || data.settings.achievementsEnabled && requiresAchievementHydrate(data.achievements, data.settings.achievementsEnabled) || requiresAsceHydrate(data.siteState);
	}
	async function requiresSeasonChangeHydrate(state) {
		const path = await discoverBattlePassPath({ knownUrl: state?.battlePass?.url });
		return path !== void 0 && path !== battlePassControlCenterPath(state?.battlePass?.url);
	}
	async function hydrateAsceData(data, options = {}) {
		if (!data.siteState.communityEvent?.isLive) return;
		if (!await didRefreshAsceCommunityHours(data.siteState, { force: options.force === true })) return;
		await saveSiteState(data.siteState);
		const asceUpdatedAt = await peekAsceLastUpdatedAt();
		const nowMs = Date.now();
		const asceResult = optimize(buildContext(snapshotForOptimize(data), data.settings, data.siteState, nowMs));
		return rememberGathered({
			...data,
			result: asceResult,
			nowMs,
			...asceUpdatedAt !== void 0 && { asceUpdatedAt }
		});
	}
	async function hydrateGatheredData(options = {}) {
		const remote = await gatherData({
			remote: true,
			forceSite: options.force === true
		});
		return await hydrateAsceData(remote, { force: options.force === true }) ?? remote;
	}
	function renderSectionDivider() {
		return "<hr class=\"ao-divider\" />";
	}
	function renderNotifySwitch(options) {
		return `
      <label class="ao-switch${options.isSmall === true ? " ao-switch-sm" : ""}">
        <span class="ao-switch-copy">
          <span class="ao-switch-title">${escapeHtml(options.title)}</span>
          <span class="ao-switch-hint">${escapeHtml(options.hint)}</span>
        </span>
        <input type="checkbox" id="${escapeHtml(options.id)}" class="ao-switch-input" ${options.isChecked ? "checked" : ""}/>
        <span class="ao-switch-track" aria-hidden="true"><span class="ao-switch-knob"></span></span>
      </label>`;
	}
	function renderNotifyTypeSwitches(settings) {
		const switches = NOTIFICATION_TYPE_KEYS.map((key) => {
			const copy = NOTIFICATION_TYPE_COPY[key];
			return renderNotifySwitch({
				id: `ao-notify-type-${key}`,
				title: copy.title,
				hint: copy.hint,
				isChecked: isNotificationTypeEnabled(settings, key),
				isSmall: true
			});
		}).join("");
		return `
      <div class="ao-notify-types"${settings.browserNotifications ? "" : " data-off=\"\""}>
        ${switches}
      </div>`;
	}
	function renderHydrateBanner(message) {
		return `<div class="ao-hydrate" role="status" aria-live="polite"><span class="ao-spinner" aria-hidden="true"></span><span>${escapeHtml(message)}</span></div>`;
	}
	function renderSkeletonBars() {
		return SKELETON_BAR_WIDTHS.map((width) => `<div class="ao-skel" style="width:${width}"></div>`).join("");
	}
	function renderPanelError(message) {
		return `
    <div class="ao-heading">AWA Toolkit</div>
    <div class="ao-note">${escapeHtml(message)}</div>
  `;
	}
	function renderPanelSkeleton(message = "Loading recommendations…") {
		return `
    <div class="ao-heading">AWA Toolkit</div>
    ${renderHydrateBanner(message)}
    <div id="ao-action-plan" class="ao-skel-block">
      <div class="ao-heading">What to do</div>
      ${renderSkeletonBars()}
    </div>
    ${renderSectionDivider()}
    <div class="ao-skel-block">
      ${renderSkeletonBars()}
    </div>
    <div class="ao-actions">
      <button type="button" disabled>Equip Recommended</button>
      <button type="button" class="ao-secondary" disabled>Open Full Panel</button>
    </div>
  `;
	}
	function renderModalSkeleton() {
		return `
    ${renderHydrateBanner("Loading recommendations…")}
    <div id="ao-action-plan" class="ao-skel-block">
      <div class="ao-heading">What to do</div>
      ${renderSkeletonBars()}
    </div>
    ${renderSectionDivider()}
    <div class="ao-skel-block">${renderSkeletonBars()}</div>
  `;
	}
	function formatEquippedLabel(result) {
		if (!result.current) return "None detected";
		return artifactsForDisplay(result.current).map((artifact) => {
			return artifact.slotLocked === true ? `${artifact.displayName} (locked)` : artifact.displayName;
		}).join(" + ");
	}
	function breakdownLabel(key) {
		return BREAKDOWN_LABELS[key] ?? key;
	}
	function formatArpLossBreakdownLines(lines) {
		return lines.map((line) => {
			const sign = line.delta > 0 ? "−" : "+";
			return `${breakdownLabel(line.key)}: ${String(line.from)} → ${String(line.to)} (${sign}${String(Math.abs(line.delta))})`;
		});
	}
	function formatBreakdownLine(entry) {
		const parts = [entry.base];
		if (entry.categoryBonus !== 0) parts.push(entry.categoryBonus);
		if (entry.allArpBonus !== 0) parts.push(entry.allArpBonus);
		return parts.length === 1 ? `~${entry.total} ARP` : `~${entry.total} (${parts.join(" + ")})`;
	}
	function renderBreakdown(result) {
		if (!result) return "";
		const rows = Object.entries(result.breakdown).filter(([, entry]) => entry.total !== 0).map(([k, entry]) => `<div class="ao-row ao-muted">${escapeHtml(breakdownLabel(k))}: ${formatBreakdownLine(entry)}</div>`).join("");
		return `
    ${result.activeSetNames.length > 0 ? `<div class="ao-row"><strong>Set:</strong> ${escapeHtml(result.activeSetNames.join(", "))}</div>` : ""}
    <div class="ao-row">Estimated lock-window ARP: <strong>${result.weeklyArp}</strong></div>
    ${result.marketplaceSavingsArp > 0 ? `<div class="ao-row">Market savings: <strong>${result.marketplaceSavingsArp}</strong></div>` : ""}
    <div class="ao-row">All ARP multiplier: <strong>${(result.allArpPct * 100).toFixed(0)}%</strong></div>
    <details>
      <summary class="ao-muted">Breakdown</summary>
      ${rows}
    </details>
  `;
	}
	function renderTextLink(label, url, dateAccessed) {
		const accessedSuffix = dateAccessed ? ` (on ${dateAccessed})` : "";
		return `<a class="ao-text-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>${accessedSuffix}`;
	}
	function formatCreditDateTime(iso) {
		const ms = Date.parse(iso);
		if (Number.isNaN(ms)) return;
		const date = new Date(ms);
		return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
	}
	function renderCredits(options) {
		if (CREDIT_SOURCES.length === 0) return "";
		const asceStamp = options?.asceUpdatedAt === void 0 ? void 0 : formatCreditDateTime(options.asceUpdatedAt);
		const sourceLinks = CREDIT_SOURCES.map((source) => {
			const dateAccessed = source.id === "asce" ? asceStamp : source.dateAccessed;
			return renderTextLink(source.label, source.url, dateAccessed);
		}).join(", ");
		if (options?.compact) return `<div class="ao-muted ao-credit">Sources: ${sourceLinks}</div>`;
		const detailLinks = CREDIT_SOURCES.flatMap((source) => source.links ?? []).map((link) => renderTextLink(link.label, link.url)).join(", ");
		return `<div class="ao-muted ao-credit">Sources: ${sourceLinks}${detailLinks ? ` · ${detailLinks}` : ""}</div>`;
	}
	function renderMarketplaceDiscountPriorityBlock(result) {
		const hint = result.marketplaceDiscountPriority;
		if (!hint?.pending || !hint.note) return "";
		const lossLines = hint.arpLossLines ?? [];
		const breakdown = lossLines.length > 0 ? `<details>
      <summary class="ao-muted">ARP loss breakdown (~${String(hint.arpDelta)} total)</summary>
      ${formatArpLossBreakdownLines(lossLines).map((line) => `<div class="ao-row ao-muted">${escapeHtml(line)}</div>`).join("")}
    </details>` : "";
		return `<div class="ao-note ao-marketplace-discount-priority">
    <div>${escapeHtml(hint.note)}</div>
    ${breakdown}
  </div>`;
	}
	function renderVaultDiscountBlock(result) {
		const priority = renderMarketplaceDiscountPriorityBlock(result);
		const hint = result.vaultDiscount;
		if (!hint || hint.dismissed || !hint.note) return priority;
		const vault = `<div class="ao-note ao-vault-discount">
    <div>${escapeHtml(hint.note)}</div>
    <div class="ao-note-actions">
      <button type="button" class="ao-secondary" data-ao-dismiss-vault="${escapeHtml(hint.cycleId)}">Skip vault discount</button>
    </div>
  </div>`;
		return priority ? `${priority}${vault}` : vault;
	}
	function renderVaultDiscountRestore(result) {
		if (!result.vaultDiscount?.dismissed) return "";
		return `<div class="ao-row">
    Game Vault discount recs skipped for this rotation
    <button type="button" class="ao-secondary" data-ao-restore-vault>Restore</button>
  </div>`;
	}
	function renderTwitchPickRuleList(order) {
		return `<ol id="ao-twitch-pick-rules" class="ao-pick-rules">${order.map((rule, index) => `
    <li class="ao-pick-rule" data-rule="${escapeHtml(rule)}">
      <span class="ao-pick-rule-label">${escapeHtml(TWITCH_PICK_RULE_LABELS[rule])}</span>
      <button type="button" class="ao-secondary ao-pick-rule-move" data-ao-pick-move="up" ${index === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
      <button type="button" class="ao-secondary ao-pick-rule-move" data-ao-pick-move="down" ${index === order.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
    </li>`).join("")}</ol>`;
	}
	function renderTwitchSettingsFieldsHtml(settings) {
		return `
      <div class="ao-heading">Twitch account</div>
      <div class="ao-muted">Needed for follows, stream titles, and title-match rules. Opens Twitch Device Code authorize once.</div>
      ${renderTwitchAuthControlsHtml({ settings: true })}
      <div class="ao-heading">Open stream priority</div>
      <div class="ao-muted">Reorder rules (↑↓). Never watch always excludes; random always last. Preferred uses the Preferred streams list below.</div>
      ${renderTwitchPickRuleList(settings.twitchPickRuleOrder)}
      <div class="ao-heading">Preferred stream title pattern</div>
      <div class="ao-muted">Case-insensitive RegExp for title-match rules (needs Twitch connect for titles). Default <code>drops</code>. Blank skips those rules.</div>
      <input type="text" id="ao-twitch-title-pattern" class="ao-textarea" value="${escapeHtml(settings.twitchTitlePreferPattern)}" placeholder="drops"/>
      <div class="ao-heading">Preferred streams</div>
      <div class="ao-muted">One login per line. Used by the Preferred rule in Open stream priority (top to bottom when that rule runs).</div>
      <textarea id="ao-preferred-twitch" class="ao-textarea" rows="4" placeholder="ludwig">${escapeHtml(settings.preferredTwitchStreamers.join("\n"))}</textarea>
      <div class="ao-heading">Never watch streams</div>
      <div class="ao-muted">One login per line. These channels are never opened — including when they appear on the preferred list.</div>
      <textarea id="ao-blocked-twitch" class="ao-textarea" rows="4" placeholder="example_channel">${escapeHtml(settings.blockedTwitchStreamers.join("\n"))}</textarea>
  `;
	}
	async function applyVaultDiscountDismiss(cycleId) {
		await saveArtifactSettings({ vaultDiscountDismissedCycle: cycleId });
	}
	async function restoreVaultDiscountRecs() {
		await saveArtifactSettings({ vaultDiscountDismissedCycle: "" });
	}
	function bindVaultDiscountActions(root, onChanged) {
		const dismiss = root.querySelector("[data-ao-dismiss-vault]");
		dismiss?.addEventListener("click", () => {
			const cycleId = dismiss.dataset.aoDismissVault;
			if (!cycleId) return;
			applyVaultDiscountDismiss(cycleId).then(() => onChanged());
		});
		root.querySelector("[data-ao-restore-vault]")?.addEventListener("click", () => {
			restoreVaultDiscountRecs().then(() => onChanged());
		});
	}
	function supplementalNotes(notes) {
		return notes.filter((note) => {
			if (/Battle Pass ARP Boost/i.test(note)) return false;
			if (/All-ARP%/i.test(note) && /community|unlocked by community/i.test(note)) return false;
			if (/^~\d+\s*ARP\b/i.test(note)) return false;
			return true;
		});
	}
	function renderCommunityEventBlock(siteState, options) {
		const event = siteState?.communityEvent;
		if (!event?.isLive) return "";
		const title = escapeHtml(event.title ?? "Steam Community Event");
		const pendingParts = describeCommunityEventPendingParts(event);
		const pending = `<strong>${escapeHtml(pendingParts.text)}</strong>`;
		const lines = [`<div><strong>${title}</strong></div>`, `<div>${event.personalHours}h played · ${pending}</div>`];
		if (pendingParts.later) lines.push(`<div class="ao-muted">${escapeHtml(pendingParts.later)}</div>`);
		if (options?.detailed) {
			const awardParts = [];
			if (event.awardedArp > 0) awardParts.push(`${event.awardedArp} on event page`);
			if ((event.receivedArpFromLog ?? 0) > 0) awardParts.push(`${event.receivedArpFromLog} in ARP Log`);
			if (awardParts.length > 0) lines.push(`<div class="ao-muted">Awarded: ${awardParts.join(" · ")}</div>`);
		}
		lines.push(`<div>${renderTextLink("Open event", event.url)}</div>`);
		return `<div class="ao-note">${lines.join("")}</div>`;
	}
	function renderBattlePassBlock(siteState, options = {}) {
		const bp = siteState?.battlePass;
		if (!bp) return "";
		const remaining = battlePassRemainingMs(bp);
		let endsPart = "";
		if (remaining !== void 0) endsPart = ` · ends in ${formatMs(remaining)}`;
		else if (bp.endsInText) endsPart = ` · ends in ${escapeHtml(bp.endsInText)}`;
		const lines = [`<div><strong>Battle Pass</strong> · ${bp.tokens ?? "?"} / ${bp.tokensMax ?? "?"} tokens${endsPart}</div>`];
		if (bp.needsStart === true) lines.push("<div><strong>Not started</strong> — Start required before ARP progresses this season</div>");
		else if (bp.readyToClaim > 0) {
			const arpBoostPart = bp.readyToClaimArp > 0 ? ` (${bp.readyToClaimArp} ARP Boost)` : "";
			lines.push(`<div><strong>${bp.readyToClaim} ready to claim</strong>${arpBoostPart}</div>`);
		}
		if (options.showClaimAll === true) {
			const skipArp = options.shouldSkipArpBoosts === true ? " data-skip-arp=\"1\"" : "";
			lines.push(`<div class="ao-note-actions"><button type="button" class="ao-claim-btn"${skipArp}>${battlePassClaimButtonLabel(options.shouldSkipArpBoosts === true)}</button></div>`);
		}
		lines.push(`<div>${renderTextLink("Open Battle Pass", bp.url)}</div>`);
		return `<div class="ao-note">${lines.join("")}</div>`;
	}
	function renderCooldownBlock(settings, slotLocks) {
		if (!slotLocks) return "";
		const lockedSlots = [
			1,
			2,
			3
		].filter((position) => slotLocks[position] === true);
		if (lockedSlots.length === 0) return "";
		return `<div class="ao-note">24h slot cooldown: ${formatLockedSlotParts(settings, lockedSlots, slotLocks).join(", ")}</div>`;
	}
	function renderArpLogCard(siteState) {
		const arp = siteState?.arpLog;
		if (!arp) return "";
		const when = new Date(arp.scrapedAt).toLocaleString();
		const redeemable = arp.redeemableArp?.toLocaleString() ?? "?";
		const today = arp.todayDelta === void 0 ? "" : `<div>Today so far: <strong>+${arp.todayDelta}</strong> ARP</div>`;
		const recent = arp.recent.slice(0, 5).map((entry) => `<div class="ao-muted">${escapeHtml(entry.action)} · ${entry.arp}</div>`).join("");
		return `<div class="ao-note">
      <div><strong>ARP Log</strong> · scraped ${escapeHtml(when)}</div>
      <div>Redeemable: <strong>${redeemable}</strong></div>
      ${today}
      ${recent ? `<div style="margin-top:6px">Recent:</div>${recent}` : ""}
    </div>`;
	}
	function renderActivityCapsCard(siteState) {
		if (!siteState) return "";
		const caps = siteState.caps;
		const rows = Object.keys(ACTIVITY_LABELS).map((key) => {
			const status = caps[key];
			if (status === "unknown") return "";
			const label = ACTIVITY_LABELS[key] ?? key;
			const word = status === "available" ? "available" : "done / capped";
			return `<div class="${(status === "available" ? "" : " ao-muted").trim()}">${escapeHtml(label)} · ${word}</div>`;
		}).filter(Boolean);
		if (rows.length === 0) return "";
		return `<div class="ao-note">
      <div><strong>Activity caps</strong>${siteState.capsScrapedAt ? ` · ${escapeHtml(new Date(siteState.capsScrapedAt).toLocaleString())}` : ""}</div>
      ${rows.join("")}
    </div>`;
	}
	function renderStatusSection(settings, siteState, options = {}) {
		const cards = [
			renderBattlePassBlock(siteState, {
				showClaimAll: options.showBattlePassClaimAll === true,
				shouldSkipArpBoosts: options.shouldSkipArpBoosts === true
			}),
			renderCommunityEventBlock(siteState, { detailed: true }),
			renderCooldownBlock(settings, options.slotLocks),
			renderActivityCapsCard(siteState),
			renderArpLogCard(siteState)
		].filter(Boolean);
		if (cards.length === 0) return "";
		return `
    <div class="ao-heading">Status</div>
    ${cards.join("")}
  `;
	}
	function formatSwapMessage(result) {
		if (result.dailySwap) return `<div class="ao-row">${wrapArtifactNames(result.dailySwap.reason)}</div>`;
		const currentIds = new Set((result.current?.artifacts ?? []).map((a) => a.instanceId));
		const bestIds = new Set((result.best?.artifacts ?? []).map((a) => a.instanceId));
		if (bestIds.size > 0 && bestIds.size === currentIds.size && bestIds.isSubsetOf(currentIds)) return `<div class="ao-row ao-muted">Current loadout matches the recommendation.</div>`;
		return (result.current?.artifacts.length ?? 0) < 3 ? `<div class="ao-row ao-muted">Equipped slots are incomplete (${result.current?.artifacts.length ?? 0}/3) — use Equip Recommended to fill empty slots.</div>` : `<div class="ao-row ao-muted">Could not compute a single-piece swap — use Equip Recommended.</div>`;
	}
	function renderUpgradePath(upgrades, fragments, options = {}) {
		if (upgrades.length === 0) return `<div class="ao-row ao-muted">No ARP upgrades left on owned artifacts.</div>`;
		const shouldShowUpgradeButtons = options.shouldShowUpgradeButtons !== false;
		const seenAffordable = new Set();
		let hasReachedSave = false;
		return upgrades.map((upgrade) => {
			const step = `${TIER_LABELS[upgrade.fromTier]} → ${TIER_LABELS[upgrade.toTier]}`;
			const gain = `+${upgrade.arpGain} ARP/mo`;
			if (upgrade.isAffordable) {
				const isFirstAffordable = !seenAffordable.has(upgrade.artifact.instanceId);
				seenAffordable.add(upgrade.artifact.instanceId);
				const verb = isFirstAffordable ? "Upgrade" : "Then";
				const button = shouldShowUpgradeButtons && isFirstAffordable ? `<button type="button" class="ao-upgrade-btn" data-id="${upgrade.artifact.instanceId}">Upgrade</button>` : "";
				return `
        <div class="ao-row">
          ${verb} <strong>${wrapArtifactNames(upgrade.artifact.displayName)}</strong>
          ${step}
          (${upgrade.fragmentCost} frag, ${gain}, ${upgrade.efficiency.toFixed(1)} ARP/frag)
          ${button}
        </div>`;
			}
			if (!hasReachedSave) {
				hasReachedSave = true;
				return `
        <div class="ao-row ao-muted">
          Save for <strong>${wrapArtifactNames(upgrade.artifact.displayName)}</strong>
          ${step}
          (need ${upgrade.fragmentCost}, have ${fragments}, ${gain})
        </div>`;
			}
			return `
        <div class="ao-row ao-muted">
          Then <strong>${wrapArtifactNames(upgrade.artifact.displayName)}</strong>
          ${step}
          (${upgrade.fragmentCost} frag, ${gain})
        </div>`;
		}).join("");
	}
	function renderResultBody(result, snapshot, settings, siteState, options = {}) {
		const scrapedAt = snapshot?.scrapedAt ? new Date(snapshot.scrapedAt).toLocaleString() : "never";
		const fragments = settings.manualFragments ?? snapshot?.fragments ?? 0;
		const hydrateBanner = options.isHydrating ? renderHydrateBanner("Updating in the background…") : "";
		const extras = supplementalNotes(result.notes).map((n) => `<div class="ao-note">${wrapArtifactNames(n)}</div>`).join("");
		const vaultDiscount = renderVaultDiscountBlock(result);
		const hasMarketDiscountLoadout = (result.marketDiscountLoadout?.marketDiscountPct ?? 0) >= .1 || result.marketplaceDiscountPriority?.pending === true && (result.marketDiscountLoadout?.marketDiscountPct ?? 0) > 0;
		const areActionsEnabled = areAccountActionsEnabled(settings);
		const areAchievementsOn = areAchievementsEnabled(settings);
		const achievementSettings = options.achievementSettings ?? defaultAchievementSettings;
		const achievementsHtml = renderAchievementsPanel({
			snapshot: options.achievements,
			settings: achievementSettings,
			isEnabled: areAchievementsOn,
			...options.achievementCooldowns !== void 0 && { cooldowns: options.achievementCooldowns }
		});
		const upgrades = renderUpgradePath(result.upgrades, fragments, { shouldShowUpgradeButtons: areActionsEnabled });
		const swap = formatSwapMessage(result);
		const status = renderStatusSection(settings, siteState, {
			...snapshot?.slotLocks !== void 0 && { slotLocks: snapshot.slotLocks },
			showBattlePassClaimAll: areActionsEnabled && shouldShowBattlePassClaimAll(siteState?.battlePass, result.deferBattlePassClaims === true),
			shouldSkipArpBoosts: shouldSkipArpInBattlePassClaimAll(siteState?.battlePass, result.deferBattlePassClaims === true)
		});
		const equippedLabel = formatEquippedLabel(result);
		const activityToggles = Object.keys(settings.activities).map((key) => {
			const a = settings.activities[key];
			const label = ACTIVITY_LABELS[key] ?? key;
			return `
        <label class="ao-toggle">
          <input type="checkbox" data-activity="${key}" ${a.enabled ? "checked" : ""}/>
          ${label} <span class="ao-muted">(freq)</span>
          <input type="number" min="0" max="2" step="0.1" data-freq="${key}" value="${a.frequency}"/>
        </label>`;
		}).join("");
		const achievementsBodyClass = areAchievementsOn ? "" : " ao-body--off";
		const achievementsSettingsHtml = `<div class="ao-notify">
      ${renderAchievementHelperSwitch(areAchievementsOn)}
      <div class="ao-body${achievementsBodyClass}">
        ${renderAchievementAutoControls(achievementSettings)}
      </div>
    </div>`;
		return `
    <div class="ao-notify">
      ${renderNotifySwitch({
			id: "ao-account-actions",
			title: "Account actions",
			hint: "Equip artifacts, upgrade, and claim Battle Pass for you. Use at your own risk.",
			isChecked: areActionsEnabled
		})}
      <div class="ao-account-action-subs"${areActionsEnabled ? "" : " data-off=\"\""}>
        ${renderNotifySwitch({
			id: "ao-auto-equip",
			title: "Auto-equip recommended",
			hint: "Equips ready swaps (and deferred “Equip in …” when the wait ends) without asking. Aggressive — starts 24h locks on its own.",
			isChecked: settings.autoEquipArtifacts,
			isSmall: true
		})}
      </div>
    </div>
    <div class="ao-notify">
      ${renderNotifySwitch({
			id: "ao-marketplace-discount-priority",
			title: "Marketplace discount prioritization",
			hint: hasMarketDiscountLoadout ? "Equips your ≥10% discount set, then turns off after." : "Needs a ≥10% discount set (Stanley Excavation or Light Warping Platinum).",
			isChecked: settings.marketplaceDiscountPriorityPending
		})}
    </div>
    ${achievementsSettingsHtml}
    <div class="ao-notify">
      ${renderNotifySwitch({
			id: "ao-browser-notifications",
			title: "Desktop notifications",
			hint: "Master switch. Turning this on asks the browser for permission.",
			isChecked: settings.browserNotifications
		})}
      ${renderNotifyTypeSwitches(settings)}
    </div>
    ${hydrateBanner}
    ${achievementsHtml}
    <div class="ao-muted">Inventory snapshot: ${scrapedAt} · Fragments: ${String(fragments)}</div>
    ${vaultDiscount}
    ${extras}
    ${renderSectionDivider()}
    <div class="ao-heading">Recommended loadout</div>
    <div class="ao-row"><strong>${wrapArtifactNames(comboLabel(result.best))}</strong></div>
    ${renderBreakdown(result.best)}
    <div class="ao-heading">Currently equipped</div>
    <div class="ao-row">${wrapArtifactNames(equippedLabel)}</div>
    ${result.current ? renderBreakdown(result.current) : ""}
    <div class="ao-heading">Suggested swap</div>
    ${swap}
    <div class="ao-heading">Upgrade priority</div>
    ${upgrades}
    ${status}
    <details class="ao-advanced">
      <summary>Advanced / manual overrides</summary>
      <div class="ao-heading">Activity profile</div>
      ${renderVaultDiscountRestore(result)}
      ${activityToggles}
      <div class="ao-row">
        Target Game Vault purchase (ARP):
        <input type="number" id="ao-vault-price" min="0" step="1" value="${settings.pendingVaultPurchaseArp}"/>
      </div>
      <div class="ao-row">
        Manual fragment override (blank = scraped):
        <input type="number" id="ao-manual-frags" min="0" step="1" value="${String(settings.manualFragments)}" placeholder="auto"/>
      </div>
      ${renderTwitchSettingsFieldsHtml(settings)}
      <div class="ao-heading">UTC daily cutoff</div>
      <div class="ao-muted">Hours before 00:00 UTC to keep free for Twitch / Time on Site. Raise this if a 24h All-ARP% lock would leave too little time after it ends (a +1 community bump is not worth squeezing Twitch).</div>
      <div class="ao-row">
        <input type="number" id="ao-utc-daily-cutoff" min="0" max="12" step="0.5" value="${settings.utcDailyEndBufferHours}"/>
      </div>
      <div class="ao-heading">Manual artifacts</div>
      <div class="ao-muted">Only needed if auto-scrape fails.</div>
      <div class="ao-row">
        <select id="ao-manual-family">
          ${ARTIFACTS.map((a) => `<option value="${a.id}">${a.id}</option>`).join("")}
        </select>
        <select id="ao-manual-tier">
          ${Object.entries(TIER_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}
        </select>
        <button type="button" id="ao-add-manual">Add</button>
      </div>
      <div id="ao-manual-list" class="ao-row">
        ${settings.manualArtifacts.length === 0 ? "<span class=\"ao-muted\">None</span>" : settings.manualArtifacts.map((m, index) => `<div>${m.familyId} @ ${TIER_LABELS[m.tier]}
                      <button type="button" class="ao-remove-manual ao-secondary" data-index="${index}">Remove</button>
                     </div>`).join("")}
      </div>
    </details>
  `;
	}
	function readActivitiesFromForm(root, current) {
		const activities = { ...current };
		for (const key of Object.keys(activities)) {
			const enabled = root.querySelector(`input[data-activity="${CSS.escape(key)}"]`)?.checked;
			const frequencyRaw = root.querySelector(`input[data-freq="${CSS.escape(key)}"]`)?.value ?? "";
			const frequency = Number(frequencyRaw);
			activities[key] = {
				enabled: enabled ?? activities[key].enabled,
				frequency: frequencyRaw.trim() === "" || Number.isNaN(frequency) ? activities[key].frequency : frequency
			};
		}
		return activities;
	}
	function readTitlePreferPattern(root) {
		const input = root.querySelector("#ao-twitch-title-pattern");
		if (!input) return { kind: "missing" };
		const pattern = normalizeTwitchTitlePreferPattern(input.value);
		if (pattern && !compileTwitchTitlePreferRegex(pattern)) return {
			kind: "invalid",
			pattern
		};
		return {
			kind: "ok",
			pattern
		};
	}
	async function didPersistTwitchFormSettings(root) {
		const patch = {};
		const twitchInput = root.querySelector("#ao-preferred-twitch");
		if (twitchInput) patch.preferredTwitchStreamers = parsePreferredTwitchStreamers(twitchInput.value);
		const blockedTwitchInput = root.querySelector("#ao-blocked-twitch");
		if (blockedTwitchInput) patch.blockedTwitchStreamers = parsePreferredTwitchStreamers(blockedTwitchInput.value);
		const titlePattern = readTitlePreferPattern(root);
		if (titlePattern.kind === "invalid") {
			await showAoAlert(`Invalid title pattern RegExp: ${titlePattern.pattern}`, "Prefer title pattern");
			return false;
		}
		if (titlePattern.kind === "ok") patch.twitchTitlePreferPattern = titlePattern.pattern;
		const pickRules = root.querySelector("#ao-twitch-pick-rules");
		if (pickRules) patch.twitchPickRuleOrder = normalizeTwitchPickRuleOrder([...pickRules.querySelectorAll("[data-rule]")].map((item) => item.dataset.rule));
		if (Object.keys(patch).length === 0) return true;
		await saveArtifactSettings(patch);
		return true;
	}
	async function persistFormSettings(root) {
		const settings = await getArtifactSettings();
		const patch = { activities: readActivitiesFromForm(root, settings.activities) };
		const vaultInput = root.querySelector("#ao-vault-price");
		if (vaultInput) {
			const vault = Number(vaultInput.value);
			patch.pendingVaultPurchaseArp = Number.isNaN(vault) ? 0 : vault;
		}
		const fragsRaw = root.querySelector("#ao-manual-frags")?.value ?? "";
		const parsedFrags = Number(fragsRaw);
		if (fragsRaw.trim() !== "" && !Number.isNaN(parsedFrags)) patch.manualFragments = parsedFrags;
		if (!await didPersistTwitchFormSettings(root)) return;
		const cutoffInput = root.querySelector("#ao-utc-daily-cutoff");
		if (cutoffInput) {
			const cutoff = Number(cutoffInput.value);
			patch.utcDailyEndBufferHours = Number.isNaN(cutoff) ? settings.utcDailyEndBufferHours : clampUtcDailyEndBufferHours(cutoff);
		}
		await saveArtifactSettings(patch);
	}
	async function confirmAndApplyLoadout(result, settings) {
		await confirmAndApplyCombo(result.best, result.current, settings, "recommended", { result });
	}
	async function didClearMarketplaceDiscountPriorityAfterEquip(worn) {
		if (!(await getArtifactSettings()).marketplaceDiscountPriorityPending) return false;
		if (!hasMarketDiscountArtifacts(Array.isArray(worn) ? worn : worn?.artifacts)) return false;
		await saveArtifactSettings({ marketplaceDiscountPriorityPending: false });
		showAoToast("Market-discount equipped — you have ~24h to shop. Back to ARP optimization.");
		return true;
	}
	function wornAfterAppliedEquip(current, target, plan, applied) {
		if (applied.length === 0) return current?.artifacts ?? [];
		return artifactsAfterImmediateEquip(current, target, {
			...plan,
			now: plan.now.filter((change) => applied.some((row) => row.artifactId === change.artifactId && row.position === change.position))
		});
	}
	async function confirmAndApplyCombo(combo, current, settings, label, options) {
		await didConfirmAndApplyCombo(combo, current, settings, label, options);
	}
	async function didConfirmAndApplyCombo(combo, current, settings, label, options) {
		const result = options?.result;
		const isSkipConfirm = options?.skipConfirm === true;
		if (isSkipConfirm) {
			if (!areAccountActionsEnabled(settings)) return false;
		} else if (!await didAllowAccountActions()) return false;
		if (!combo || combo.artifacts.length === 0) {
			if (!isSkipConfirm) await showAoAlert(`No ${label} loadout available.`);
			return false;
		}
		const resolved = await resolveLoadoutPlan(combo, current, settings, label, {
			...result !== void 0 && { result },
			skipConfirm: isSkipConfirm
		});
		if (!resolved) return false;
		const currentlyEquipped = (current?.artifacts ?? []).filter((artifact) => artifact.equippedPosition !== void 0).map((artifact) => ({
			artifactId: artifact.instanceId,
			position: artifact.equippedPosition
		}));
		const { allOk, results, applied } = await applyLoadout(resolved.now, currentlyEquipped);
		const worn = wornAfterAppliedEquip(current, combo, resolved, applied);
		if (allOk || applied.length > 0) {
			if (applied.length > 0) await confirmShowroomLoadout(applied);
			await didClearMarketplaceDiscountPriorityAfterEquip(worn);
			notifyLoadoutResult(allOk, results, label);
			return applied.length > 0;
		}
		return didRecoverFailedEquip(resolved, label, results);
	}
	async function didRecoverFailedEquip(resolved, label, results) {
		const { snapshot, didChange } = await resyncShowroomSnapshot();
		await reloadOptimizerFromCache();
		if (snapshot !== void 0 && resolved.now.every((target) => snapshot.artifacts.some((artifact) => artifact.instanceId === target.artifactId && artifact.equippedPosition === target.position))) {
			showAoToast("Those artifacts were already equipped. Recommendations updated.");
			return false;
		}
		if (didChange) {
			showAoToast("Showroom was out of date. Recommendations updated.");
			return false;
		}
		notifyLoadoutResult(false, results, label);
		return false;
	}
	function namedLoadout(label, activeSetNames) {
		return !activeSetNames || activeSetNames.length === 0 ? label : `${label} (${activeSetNames.join(", ")})`;
	}
	async function explainNothingToEquip(label, plan, settings, options) {
		const named = namedLoadout(label, options?.activeSetNames);
		const lines = [];
		if (plan.later.length > 0) {
			lines.push(`No unlocked slots for ${named} yet.`);
			if (plan.laterNames.length > 0) lines.push(`Still needed: ${plan.laterNames.join(", ")}.`);
		} else if (options?.allArpLabel) lines.push(`The ${named} loadout is already equipped.`, `All-ARP% still needed:\n${options.allArpLabel}`);
		else lines.push(`The ${named} loadout is already equipped.`);
		if (plan.lockedSlots.length > 0) {
			const parts = formatLockedSlotParts(settings, plan.lockedSlots, options?.slotLocks);
			lines.push(`Slots on cooldown: ${parts.join(", ")}.`);
		}
		lines.push("Use Refresh if lock icons look out of date.");
		await showAoAlert(lines.join("\n\n"));
	}
	function allArpTargetArtifacts(result) {
		const deferred = result?.deferredAllArp?.artifacts;
		if (deferred && deferred.length > 0) return deferred;
		const loadout = result?.allArpLoadout?.artifacts;
		return loadout && loadout.length > 0 ? loadout : void 0;
	}
	async function resolveAllArpWhenRecommendedEquipped(current, settings, result, recommendedPlan, options) {
		const isSkipConfirm = options?.skipConfirm === true;
		const allArp = allArpTargetArtifacts(result);
		if (!allArp || isSameLoadout(current?.artifacts, allArp)) {
			if (!isSkipConfirm) await explainNothingToEquip("recommended", recommendedPlan, settings, {
				activeSetNames: loadoutSetNames(current?.artifacts),
				...result?.slotLocks && { slotLocks: result.slotLocks }
			});
			return;
		}
		const allArpLabel = loadoutLabel(allArp);
		const allArpSetNames = loadoutSetNames(allArp);
		const unlockedPlan = planLoadoutChanges(allArp, current, settings, result?.slotLocks);
		if (unlockedPlan.now.length > 0) {
			if (isSkipConfirm) return unlockedPlan;
			return await didConfirmNormalEquip(unlockedPlan, "All-ARP%", settings, {
				activeSetNames: allArpSetNames,
				...result?.slotLocks && { slotLocks: result.slotLocks }
			}) ? unlockedPlan : void 0;
		}
		if (!isSkipConfirm) await explainNothingToEquip("recommended", unlockedPlan, settings, {
			allArpLabel: namedLoadout(allArpLabel, allArpSetNames),
			activeSetNames: loadoutSetNames(current?.artifacts),
			...result?.slotLocks && { slotLocks: result.slotLocks }
		});
	}
	async function resolveLoadoutPlan(combo, current, settings, label, options) {
		const result = options?.result;
		const isSkipConfirm = options?.skipConfirm === true;
		const plan = planLoadoutChanges(combo.artifacts, current, settings, result?.slotLocks);
		const activeSetNames = loadoutSetNames(combo.artifacts);
		if (plan.now.length > 0) {
			if (isSkipConfirm) return plan;
			return await didConfirmNormalEquip(plan, label, settings, {
				activeSetNames,
				...result?.slotLocks && { slotLocks: result.slotLocks }
			}) ? plan : void 0;
		}
		if (plan.later.length > 0) {
			if (!isSkipConfirm) await explainNothingToEquip(label, plan, settings, {
				activeSetNames,
				...result?.slotLocks && { slotLocks: result.slotLocks }
			});
			return;
		}
		if (label === "recommended" && !isSkipConfirm) return resolveAllArpWhenRecommendedEquipped(current, settings, result, plan, { skipConfirm: isSkipConfirm });
		if (!isSkipConfirm) await explainNothingToEquip(label, plan, settings, {
			activeSetNames,
			...result?.slotLocks && { slotLocks: result.slotLocks }
		});
	}
	async function didConfirmNormalEquip(plan, label, settings, options) {
		const nowLines = plan.now.map((change) => {
			const incoming = `${change.displayName} → slot ${change.position}`;
			return change.replacedDisplayName ? `${incoming} (removing ${change.replacedDisplayName})` : incoming;
		}).join("\n");
		const lockedNote = plan.lockedSlots.length > 0 ? `\n\nLeaving locked as-is: ${formatLockedSlotParts(settings, plan.lockedSlots, options?.slotLocks).join(", ")}.` : "";
		const laterNote = plan.laterNames.length > 0 ? `\nStill needed later: ${plan.laterNames.join(", ")}.` : "";
		return didConfirmAoDialog(`Equip ${namedLoadout(label, options?.activeSetNames)} into unlocked slot(s) now?\n\n${nowLines}${lockedNote}${laterNote}\n\nThis uses the live AWA API and starts a 24h cooldown per changed slot.`, {
			title: "Equip loadout",
			confirmLabel: "Equip"
		});
	}
	function notifyLoadoutResult(isOk, results, label = "recommended") {
		const succeeded = results.filter((result) => result.ok).length;
		if (isOk) {
			if (results.length === 0) {
				showAoAlert(`The ${label} loadout is already equipped.`);
				return;
			}
			showAoToast("Loadout applied. Reloading…");
			location.reload();
			return;
		}
		if (succeeded > 0) {
			showAoToast("Partial loadout applied. Reloading…");
			location.reload();
			return;
		}
		const failed = results.find((r) => !r.ok);
		showAoAlert(`Failed to apply loadout: ${failed?.error ?? failed?.message ?? "Unknown error (slot may be locked for 24h)"}`);
	}
	async function handleAddManual(root) {
		const familyId = root.querySelector("#ao-manual-family")?.value;
		if (!familyId) return;
		const tier = artifactTierAt(Number(root.querySelector("#ao-manual-tier")?.value));
		if (tier === void 0) return;
		await saveArtifactSettings({
			manualArtifacts: [...(await getArtifactSettings()).manualArtifacts, {
				familyId,
				tier
			}],
			preferScraped: false
		});
	}
	async function handleRemoveManual(index) {
		await saveArtifactSettings({ manualArtifacts: (await getArtifactSettings()).manualArtifacts.filter((_, itemIndex) => itemIndex !== index) });
	}
	async function showLoadoutPreview(combo, label) {
		if (!combo || combo.artifacts.length === 0) {
			await showAoAlert(`No ${label} loadout available.`);
			return;
		}
		await showAoAlert(`Equip these on the Showroom:\n\n${artifactsForDisplay(combo).map((artifact) => artifact.displayName).join("\n")}`, label);
	}
	async function handleUpgradeClick(instanceId, onChanged) {
		if (!await didAllowAccountActions()) return;
		if (!await didConfirmAoDialog("Upgrade this artifact? This spends fragments and cannot be undone.", {
			title: "Upgrade artifact",
			confirmLabel: "Upgrade",
			isDanger: true
		})) return;
		const upgradeResult = await upgradeArtifact(instanceId);
		if (!upgradeResult.ok) {
			await showAoAlert(`Upgrade failed: ${upgradeResult.error ?? upgradeResult.status}`);
			return;
		}
		await applySnapshotUpgrade(instanceId);
		showAoToast("Artifact upgraded.");
		await onChanged();
		if (isControlCenterPage()) injectControlCenterPanel({ force: true });
		else if (isArtifactsShowroomPage()) injectShowroomPanel({ force: true });
	}
	function syncNotifyTypesEnabled(root, isMasterOn) {
		const types = root.querySelector(".ao-notify-types");
		if (!(types instanceof HTMLElement)) return;
		if (isMasterOn) {
			delete types.dataset.off;
			return;
		}
		types.dataset.off = "";
	}
	function syncAccountActionSubsEnabled(root, isMasterOn) {
		const subs = root.querySelector(".ao-account-action-subs");
		if (!(subs instanceof HTMLElement)) return;
		if (isMasterOn) {
			delete subs.dataset.off;
			return;
		}
		subs.dataset.off = "";
	}
	function syncAchievementsSubEnabled(root, isOn) {
		const sub = root.querySelector(":scope .ao-body");
		if (!sub) return;
		sub.classList.toggle("ao-body--off", !isOn);
	}
	function bindNotificationTypeSwitches(root) {
		for (const key of NOTIFICATION_TYPE_KEYS) root.querySelector(`#ao-notify-type-${CSS.escape(key)}`)?.addEventListener("change", (event) => {
			const input = event.currentTarget;
			if (!(input instanceof HTMLInputElement)) return;
			saveNotificationType(key, input.checked);
		});
	}
	function notificationBlockedHelp() {
		return [
			"The browser blocked notifications, or the test ping did not appear.",
			"",
			"1. If a permission popup appeared, click Allow.",
			`2. ${/Mac|iPhone|iPad/i.test(navigator.userAgent) ? "Open System Settings → Notifications. Find your browser (Zen, Firefox, Chrome, or Edge) and allow notifications." : "Open your system notification settings and allow this browser."}`,
			"3. Flip Desktop notifications on again."
		].join("\n");
	}
	function syncTwitchPickRuleMoveButtons(list) {
		const items = [...list.querySelectorAll(".ao-pick-rule")];
		for (const [index, item] of items.entries()) {
			const up = item.querySelector("[data-ao-pick-move=\"up\"]");
			const down = item.querySelector("[data-ao-pick-move=\"down\"]");
			if (up) up.disabled = index === 0;
			if (down) down.disabled = index === items.length - 1;
		}
	}
	function bindTwitchPickRuleControls(root) {
		const list = root.querySelector("#ao-twitch-pick-rules");
		if (!list) return;
		list.addEventListener("click", (event) => {
			const target = event.target;
			if (!(target instanceof Element)) return;
			const button = target.closest("[data-ao-pick-move]");
			if (!button || button.disabled || !list.contains(button)) return;
			const item = button.closest(".ao-pick-rule");
			if (!item || !list.contains(item)) return;
			const direction = button.dataset.aoPickMove;
			if (direction === "up") item.previousElementSibling?.before(item);
			else if (direction === "down") item.nextElementSibling?.after(item);
			syncTwitchPickRuleMoveButtons(list);
		});
	}
	function bindDynamicBody(root, onChanged) {
		const pendingClear = gatheredCache.current;
		if (pendingClear?.result.marketplaceDiscountPriority?.alreadyEquipped) didClearMarketplaceDiscountPriorityAfterEquip(pendingClear.result.current).then(() => reloadOptimizerFromCache());
		bindTwitchAuthControls(root, { titleLogins: collectPageTwitchLogins });
		bindTwitchPickRuleControls(root);
		root.querySelector("#ao-account-actions")?.addEventListener("change", (event) => {
			const input = event.currentTarget;
			if (!(input instanceof HTMLInputElement)) return;
			(async () => {
				if (!input.checked) {
					await saveArtifactSettings({ allowAccountActions: false });
					syncAccountActionSubsEnabled(root, false);
					await reloadOptimizerFromCache();
					return;
				}
				if (!await didConfirmAoDialog([
					"This lets AWA Toolkit change your equipped artifacts, spend fragments on upgrades, and claim Battle Pass rewards using the site APIs.",
					"",
					"Use at your own risk."
				].join("\n"), {
					title: "Enable account actions?",
					confirmLabel: "Enable",
					isDanger: true
				})) {
					input.checked = false;
					return;
				}
				await saveArtifactSettings({ allowAccountActions: true });
				syncAccountActionSubsEnabled(root, true);
				await reloadOptimizerFromCache();
			})();
		});
		root.querySelector("#ao-auto-equip")?.addEventListener("change", (event) => {
			const input = event.currentTarget;
			if (!(input instanceof HTMLInputElement)) return;
			(async () => {
				if (!input.checked) {
					await saveArtifactSettings({ autoEquipArtifacts: false });
					await reloadOptimizerFromCache();
					return;
				}
				if (!await didConfirmAoDialog([
					"Auto-equip will change your loadout as soon as the action plan says a swap is ready.",
					"",
					"That starts a 24h lock on every changed slot. Only turn this on if you want the toolkit to act on its own."
				].join("\n"), {
					title: "Enable auto-equip?",
					confirmLabel: "Enable auto-equip",
					isDanger: true
				})) {
					input.checked = false;
					return;
				}
				await saveArtifactSettings({ autoEquipArtifacts: true });
				await reloadOptimizerFromCache();
			})();
		});
		root.querySelector("#ao-marketplace-discount-priority")?.addEventListener("change", (event) => {
			const input = event.currentTarget;
			if (!(input instanceof HTMLInputElement)) return;
			(async () => {
				if (!input.checked) {
					await saveArtifactSettings({ marketplaceDiscountPriorityPending: false });
					await reloadOptimizerFromCache();
					return;
				}
				const gathered = gatheredCache.current;
				const discount = gathered?.result.marketDiscountLoadout ?? (hasMarketDiscount(gathered?.result.best) ? gathered?.result.best : void 0);
				if (!discount || !hasMarketDiscount(discount)) {
					input.checked = false;
					await showAoAlert("Marketplace discount prioritization needs a ≥10% discount set (e.g. Stanley Excavation or Light Warping Platinum).", "No market-discount set");
					return;
				}
				const arpBest = pickHighestWeeklyArpCombo(gathered?.result.current, gathered?.result.best, ...gathered?.result.alternatives ?? []);
				const delta = Math.max(0, (arpBest?.weeklyArp ?? 0) - discount.weeklyArp);
				const lossBreakdown = formatArpLossBreakdownLines(arpBest && delta > 0 ? lockWindowArpLossLines(arpBest, discount) : []);
				if (!await didConfirmAoDialog([
					"Equip your market-discount set so you can shop with the ARP marketplace discount.",
					"",
					delta > 0 ? `Estimated lock-window cost: ~${String(delta)} ARP.` : "Lock-window ARP looks similar to your best set."
				].join("\n"), {
					title: "Prioritize marketplace discount?",
					confirmLabel: "Prioritize",
					...lossBreakdown.length > 0 && { detailBox: {
						title: "Breakdown (ARP-optimal → discount)",
						lines: lossBreakdown
					} },
					afterMessage: [
						"Delay Steam Quests until after the swap when possible. Finish non-delayable dailies first if the action plan warns.",
						"",
						"After discount gear is equipped, this switch turns off and you have ~24h to buy."
					].join("\n")
				})) {
					input.checked = false;
					return;
				}
				if (hasMarketDiscount(gathered?.result.current)) {
					await saveArtifactSettings({ marketplaceDiscountPriorityPending: false });
					showAoToast("Market-discount already equipped — you have ~24h to shop.");
					input.checked = false;
					await reloadOptimizerFromCache();
					return;
				}
				await saveArtifactSettings({ marketplaceDiscountPriorityPending: true });
				await reloadOptimizerFromCache();
			})();
		});
		root.querySelector("#ao-achievements-enabled")?.addEventListener("change", (event) => {
			const input = event.currentTarget;
			if (!(input instanceof HTMLInputElement)) return;
			(async () => {
				await saveArtifactSettings({ achievementsEnabled: input.checked });
				syncAchievementsSubEnabled(root, input.checked);
				await reloadOptimizerFromCache();
			})();
		});
		root.querySelector("#ao-browser-notifications")?.addEventListener("change", (event) => {
			const input = event.currentTarget;
			if (!(input instanceof HTMLInputElement)) return;
			(async () => {
				if (!input.checked) {
					await didSetBrowserNotifications(false);
					syncNotifyTypesEnabled(root, false);
					return;
				}
				if (!isNotificationPermissionGranted()) {
					if (!await didConfirmAoDialog([
						"AWA Toolkit can ping you when:",
						"",
						"• A recommended swap is ready after a 24h lock",
						"• Community hours unlock",
						"• Game Vault opens or new games appear",
						"• A new official key giveaway is posted",
						"",
						"Your browser will ask for permission next. Click Allow.",
						"",
						"You should then see a test notification. If you do not, we will show how to turn them on in system settings."
					].join("\n"), {
						title: "Enable desktop notifications?",
						confirmLabel: "Enable"
					})) {
						input.checked = false;
						return;
					}
				}
				if (await didSetBrowserNotifications(true, gatheredCache.current)) {
					syncNotifyTypesEnabled(root, true);
					return;
				}
				input.checked = false;
				await didSetBrowserNotifications(false);
				syncNotifyTypesEnabled(root, false);
				await showAoAlert(notificationBlockedHelp(), "Notifications blocked");
			})();
		});
		bindNotificationTypeSwitches(root);
		root.querySelector("#ao-add-manual")?.addEventListener("click", () => {
			handleAddManual(root).then(onChanged);
		});
		for (const button of root.querySelectorAll(".ao-remove-manual")) button.addEventListener("click", () => {
			handleRemoveManual(Number(button.dataset.index)).then(onChanged);
		});
		bindUpgradeButtons(root, onChanged);
		bindClaimAllButtons(root);
		bindOpenTwitchButtons(root);
		bindVaultDiscountActions(root, onChanged);
		bindAchievementOpenButtons(root, onChanged);
		bindAchievementAutomationSwitches(root);
		const gathered = gatheredCache.current;
		if (gathered) bindEquipTodoButtons(root, gathered.result, gathered.settings);
	}
	function bindEquipTodoButtons(root, result, settings) {
		for (const button of root.querySelectorAll(".ao-equip-btn")) button.addEventListener("click", () => {
			const isAllArp = button.dataset.equip === "allArp";
			confirmAndApplyCombo(isAllArp ? result.allArpLoadout : result.best, result.current, settings, isAllArp ? "All-ARP%" : "recommended", { result });
		});
	}
	function bindUpgradeButtons(root, onChanged) {
		for (const button of root.querySelectorAll(".ao-upgrade-btn")) button.addEventListener("click", () => {
			handleUpgradeClick(Number(button.dataset.id), onChanged);
		});
	}
	function ensureOptimizerBackdrop() {
		let backdrop = document.querySelector(`#${BACKDROP_ID}`);
		if (!backdrop) {
			backdrop = document.createElement("div");
			backdrop.id = BACKDROP_ID;
			backdrop.style.setProperty("display", "none", "important");
			applyOpaqueBackdropChrome(backdrop);
			backdrop.addEventListener("click", () => {
				setOptimizerModalOpen(false);
			});
			document.body.append(backdrop);
		}
		return backdrop;
	}
	function setOptimizerModalOpen(isOpen) {
		const modal = document.querySelector(`#${MODAL_ID}`);
		const backdrop = ensureOptimizerBackdrop();
		if (!modal) {
			backdrop.style.setProperty("display", "none", "important");
			return;
		}
		modal.hidden = !isOpen;
		if (isOpen) {
			applyOpaqueModalChrome(modal);
			applyOpaqueBackdropChrome(backdrop);
			modal.style.setProperty("display", "block", "important");
			backdrop.style.setProperty("display", "block", "important");
		} else {
			modal.style.setProperty("display", "none", "important");
			backdrop.style.setProperty("display", "none", "important");
			hideArtifactTip();
		}
	}
	function panelTree(root) {
		return root.shadowRoot ?? root;
	}
	function modalTree(modal) {
		return panelTree(modal);
	}
	function resolveShowroomInsertTarget() {
		let target = [...document.querySelectorAll("div, p, span")].find((element) => /^Fragments:\s*\d+/i.test(element.textContent.trim())) ?? document.querySelector("#weapon-section") ?? void 0;
		if (!target) return;
		const link = target.closest("a");
		if (link) target = link;
		const parent = target.parentElement;
		return parent ? {
			parent,
			before: target.nextSibling ?? void 0
		} : void 0;
	}
	async function pickAndImportBackup(afterImport) {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = "application/json,.json";
		const file = await new Promise((resolve) => {
			let isSettled = false;
			const finish = (picked) => {
				if (isSettled) return;
				isSettled = true;
				removeEventListener("focus", onWindowFocus);
				resolve(picked);
			};
			const onWindowFocus = () => {
				setTimeout(() => {
					finish(input.files?.[0]);
				}, 300);
			};
			input.addEventListener("change", () => {
				finish(input.files?.[0]);
			}, { once: true });
			addEventListener("focus", onWindowFocus, { once: true });
			input.click();
		});
		if (!file) return;
		let text;
		try {
			text = await file.text();
		} catch (error) {
			await showAoAlert(`Could not read file: ${error instanceof Error ? error.message : String(error)}`, "Import failed");
			return;
		}
		let payload;
		try {
			payload = JSON.parse(text);
		} catch {
			await showAoAlert("Backup file is not valid JSON.", "Import failed");
			return;
		}
		let backup;
		try {
			backup = parseBackupPayload(payload);
		} catch (error) {
			await showAoAlert(error instanceof Error ? error.message : String(error), "Import failed");
			return;
		}
		if (!await didConfirmAoDialog("Import slot cooldowns and settings from this backup?\n\nTwitch login, notification history, and scrape caches are not included. Prefer Account actions / automations on one PC at a time.", {
			title: "Import backup",
			confirmLabel: "Import",
			detailBox: {
				title: "Backup",
				lines: [
					`Exported ${backup.exportedAt}`,
					`From version ${backup.appVersion}`,
					`Keys: ${Object.keys(backup.values).join(", ") || "(none)"}`
				]
			}
		})) return;
		try {
			const result = await importBackup(backup);
			showAoToast(result.appliedKeys.length > 0 ? `Imported ${String(result.appliedKeys.length)} setting group(s).` : "Backup had nothing to apply.");
			await afterImport();
		} catch (error) {
			console.error("[AWA Toolkit] Import failed:", error);
			await showAoAlert(`Could not import backup: ${error instanceof Error ? error.message : String(error)}`, "Import failed");
		}
	}
	function bindModalEvents(modal, initial) {
		let cache = initial;
		const tree = () => modalTree(modal);
		bindArtifactTips(modal.shadowRoot ?? modal);
		const paint = (data, options = {}) => {
			cache = data;
			const credits = tree().querySelector(".ao-credit");
			if (credits) credits.outerHTML = renderCredits({ ...cache.asceUpdatedAt !== void 0 && { asceUpdatedAt: cache.asceUpdatedAt } });
			const body = tree().querySelector("#ao-body");
			if (!body) return;
			hideArtifactTip();
			body.innerHTML = renderResultBody(cache.result, cache.snapshot, cache.settings, cache.siteState, {
				isHydrating: options.isHydrating === true,
				achievements: cache.achievements,
				achievementSettings: cache.achievementSettings,
				achievementCooldowns: cache.achievementCooldowns
			});
			const equipButton = tree().querySelector("#ao-equip");
			if (equipButton instanceof HTMLButtonElement) equipButton.hidden = !areAccountActionsEnabled(cache.settings);
			bindDynamicBody(body, () => refreshView());
		};
		const refreshView = async (options) => {
			const isRemote = options?.remote ?? true;
			const isForce = options?.force ?? false;
			if (options?.persist === true) await persistFormSettings(tree());
			const cached = await gatherData({ remote: false });
			const shouldHydrate = isRemote && (isForce || requiresBackgroundHydrate(cached, { force: isForce }) || await requiresSeasonChangeHydrate(cached.siteState));
			paint(cached, { isHydrating: shouldHydrate });
			scheduleHeavyAchievementAutomations(isForce);
			if (!shouldHydrate) {
				armAutoEquipFromPaintedGather(cached);
				return;
			}
			const hydrated = await hydrateGatheredData({ force: isForce });
			paint(hydrated, { isHydrating: false });
			armAutoEquipFromPaintedGather(hydrated);
			syncControlCenterFromGathered();
		};
		tree().querySelector("#ao-close")?.addEventListener("click", () => {
			setOptimizerModalOpen(false);
		});
		tree().querySelector("#ao-save")?.addEventListener("click", () => {
			(async () => {
				await persistFormSettings(tree());
				await refreshView({ persist: false });
				showAoToast("Settings saved.");
			})();
		});
		tree().querySelector("#ao-export")?.addEventListener("click", () => {
			(async () => {
				try {
					downloadBackupJson(await exportBackup());
					showAoToast("Backup downloaded.");
				} catch (error) {
					console.error("[AWA Toolkit] Export failed:", error);
					await showAoAlert(`Could not export backup: ${error instanceof Error ? error.message : String(error)}`, "Export failed");
				}
			})();
		});
		tree().querySelector("#ao-import")?.addEventListener("click", () => {
			pickAndImportBackup(async () => {
				await refreshView({ force: true });
			});
		});
		tree().querySelector("#ao-equip")?.addEventListener("click", () => {
			confirmAndApplyLoadout(cache.result, cache.settings);
		});
		tree().querySelector("#ao-refresh")?.addEventListener("click", () => {
			refreshView({ force: true });
		});
		document.addEventListener("keydown", (event) => {
			if (event.key === "Escape" && !modal.hidden) setOptimizerModalOpen(false);
		});
		const isInitialHydrating = requiresBackgroundHydrate(initial);
		paint(initial, { isHydrating: isInitialHydrating });
		if (!isInitialHydrating) armAutoEquipFromPaintedGather(initial);
		modal.__aoRefresh = refreshView;
	}
	function destroyOptimizerModal() {
		document.querySelector(`#${MODAL_ID}`)?.remove();
		document.querySelector(`#${BACKDROP_ID}`)?.remove();
	}
	function createOptimizerModal() {
		destroyOptimizerModal();
		ensureOptimizerStyles();
	}
	async function openOptimizerModal() {
		ensureOptimizerStyles();
		let modal = document.querySelector(`#alienware-artifact-optimizer`) ?? void 0;
		if (modal && !modal.shadowRoot) {
			modal.remove();
			modal = void 0;
		}
		const isNew = !modal;
		if (!modal) {
			const shell = document.createElement("div");
			shell.id = MODAL_ID;
			shell.setAttribute("role", "dialog");
			shell.setAttribute("aria-modal", "true");
			shell.setAttribute("aria-labelledby", "ao-title");
			shell.hidden = true;
			const shadow = shell.attachShadow({ mode: "open" });
			shadow.innerHTML = `
      <style>${buildModalShadowCss()}</style>
      <div class="ao-panel">
        <div class="ao-title" id="ao-title">AWA Toolkit</div>
        ${renderCredits()}
        <div id="ao-body">
          ${renderModalSkeleton()}
        </div>
        <div class="ao-actions">
          <button type="button" id="ao-equip" hidden>Equip Recommended</button>
          <button type="button" id="ao-refresh" class="ao-secondary">Refresh</button>
          <button type="button" id="ao-save" class="ao-secondary">Save Settings</button>
          <span class="ao-actions-sep" aria-hidden="true"></span>
          <button type="button" id="ao-export" class="ao-secondary" title="Download cooldowns and settings for another computer">Export</button>
          <button type="button" id="ao-import" class="ao-secondary" title="Import cooldowns and settings from a backup file">Import</button>
          <button type="button" id="ao-close" class="ao-danger">Close</button>
        </div>
      </div>
    `;
			document.body.append(shell);
			modal = shell;
		}
		setOptimizerModalOpen(true);
		if (isNew) {
			const cached = gatheredCache.current ?? await gatherData({ remote: false });
			bindModalEvents(modal, cached);
		}
		const shouldHydrate = gatheredCache.current !== void 0 && (requiresBackgroundHydrate(gatheredCache.current) || await requiresSeasonChangeHydrate(gatheredCache.current.siteState));
		if (shouldHydrate || !isNew) modal.__aoRefresh?.({ remote: shouldHydrate || !isNew });
	}
	function addOptimizerMenuButton() {
		const menuList = document.querySelector(".nav-item-mus .dropdown-menu.dropdown-menu-end");
		if (!menuList || menuList.querySelector("[data-ao-menu]")) return;
		const item = document.createElement("a");
		item.className = "dropdown-item";
		item.href = "#";
		item.dataset.aoMenu = "1";
		item.textContent = "Artifact Optimizer";
		item.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();
			openOptimizerModal();
		});
		menuList.insertBefore(item, menuList.lastElementChild);
	}
	function watchOptimizerMenuButton() {
		addOptimizerMenuButton();
		if (document.documentElement.dataset.aoMenuWatch === "1") return;
		document.documentElement.dataset.aoMenuWatch = "1";
		new MutationObserver(() => {
			if (!document.querySelector("[data-ao-menu]")) addOptimizerMenuButton();
		}).observe(document.documentElement, {
			childList: true,
			subtree: true
		});
	}
	function parkElement(element) {
		const parent = documentBody() ?? document.documentElement;
		if (element.parentElement !== parent) parent.prepend(element);
	}
	function findControlCenterMount() {
		return document.querySelector(".container.account.has-fixed-menu") ?? document.querySelector("main .container.account") ?? document.querySelector("main") ?? void 0;
	}
	function insertControlCenterHost(panel) {
		const container = findControlCenterMount();
		if (container) {
			if (panel.parentElement !== container) container.prepend(panel);
			const ach = document.querySelector(`#${ACH_PANEL_ID}`);
			if (ach && ach.previousElementSibling !== panel) panel.after(ach);
			return;
		}
		parkElement(panel);
	}
	function insertControlCenterAchievementsHost(panel) {
		const arp = document.querySelector(`#${CC_PANEL_ID}`);
		if (arp?.isConnected) {
			if (panel.previousElementSibling !== arp) arp.after(panel);
			return;
		}
		const container = findControlCenterMount();
		if (container) {
			if (panel.parentElement !== container) container.prepend(panel);
			return;
		}
		parkElement(panel);
	}
	function watchControlCenterAchievementsHost(panel) {
		insertControlCenterAchievementsHost(panel);
		if (panel.dataset.aoHostWatch === "1") return;
		panel.dataset.aoHostWatch = "1";
		new MutationObserver(() => {
			if (!panel.isConnected) {
				insertControlCenterAchievementsHost(panel);
				return;
			}
			const arp = document.querySelector(`#${CC_PANEL_ID}`);
			if (arp?.isConnected && panel.previousElementSibling !== arp) insertControlCenterAchievementsHost(panel);
		}).observe(document.documentElement, {
			childList: true,
			subtree: true
		});
	}
	function watchControlCenterHost(panel) {
		insertControlCenterHost(panel);
		if (panel.dataset.aoHostWatch === "1") return;
		panel.dataset.aoHostWatch = "1";
		new MutationObserver(() => {
			if (!panel.isConnected) {
				insertControlCenterHost(panel);
				return;
			}
			const mount = findControlCenterMount();
			if (mount && panel.parentElement !== mount && !panel.contains(mount)) insertControlCenterHost(panel);
		}).observe(document.documentElement, {
			childList: true,
			subtree: true
		});
	}
	function insertShowroomHost(panel) {
		const insert = resolveShowroomInsertTarget();
		if (!insert) {
			parkElement(panel);
			return;
		}
		if (panel.parentNode !== insert.parent) {
			if (insert.before) insert.parent.insertBefore(panel, insert.before);
			else insert.parent.append(panel);
		}
	}
	function watchShowroomHost(panel) {
		insertShowroomHost(panel);
		if (panel.dataset.aoHostWatch === "1") return;
		panel.dataset.aoHostWatch = "1";
		new MutationObserver(() => {
			if (!panel.isConnected) {
				insertShowroomHost(panel);
				return;
			}
			const parent = panel.parentElement;
			if (parent === document.body || parent === document.documentElement) insertShowroomHost(panel);
		}).observe(document.documentElement, {
			childList: true,
			subtree: true
		});
	}
	function findAchievementsMount() {
		return document.querySelector("main.flex-shrink-0 > .container") ?? document.querySelector("main > .container") ?? void 0;
	}
	async function waitForAchievementsMount() {
		if (findAchievementsMount()) return;
		await new Promise((resolve) => {
			let isSettled = false;
			const observer = new MutationObserver(() => {
				if (findAchievementsMount()) finish();
			});
			const timer = setTimeout(finish, 12e3);
			function finish() {
				if (isSettled) return;
				isSettled = true;
				observer.disconnect();
				clearTimeout(timer);
				resolve();
			}
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true
			});
		});
	}
	function insertAchievementsHost(panel) {
		const container = findAchievementsMount();
		if (container) {
			if (panel.parentElement !== container) container.prepend(panel);
			return;
		}
		insertControlCenterHost(panel);
	}
	function watchAchievementsHost(panel) {
		insertAchievementsHost(panel);
		if (panel.dataset.aoHostWatch === "1") return;
		panel.dataset.aoHostWatch = "1";
		new MutationObserver(() => {
			if (!panel.isConnected) {
				insertAchievementsHost(panel);
				return;
			}
			const mount = findAchievementsMount();
			if (mount && panel.parentElement !== mount && !panel.contains(mount)) {
				insertAchievementsHost(panel);
				return;
			}
			const parent = panel.parentElement;
			if (parent === document.body || parent === document.documentElement) insertAchievementsHost(panel);
		}).observe(document.documentElement, {
			childList: true,
			subtree: true
		});
	}
	function mountInlinePanelShadow(host, bodyHtml) {
		if (host.shadowRoot) host.shadowRoot.replaceChildren();
		const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
		shadow.innerHTML = `
    <style>${buildInlineShadowCss()}</style>
    <div class="ao-panel">
      ${bodyHtml}
    </div>
    `;
		bindArtifactTips(shadow);
		return shadow;
	}
	function replaceInlinePanelBody(panel, bodyHtml) {
		const box = panelTree(panel).querySelector(".ao-panel");
		if (box) {
			hideArtifactTip();
			box.innerHTML = bodyHtml;
			return;
		}
		mountInlinePanelShadow(panel, bodyHtml);
	}
	function bumpPanelGeneration(panel) {
		const generation = Number(panel.dataset.aoGen ?? "0") + 1;
		panel.dataset.aoGen = String(generation);
		return generation;
	}
	function isPanelGenerationCurrent(panel, generation) {
		return panel.isConnected && panel.dataset.aoGen === String(generation);
	}
	function compactLoadoutSummary(data) {
		const { todos, trace } = buildActionPlanDetailed(data.result, data.settings, data.siteState, data.nowMs);
		const isHideRecommendedEquip = isKeepingCurrentLoadout(todos) && Boolean(data.result.current);
		return {
			todos,
			trace,
			combo: isHideRecommendedEquip ? data.result.current : data.result.best,
			label: isHideRecommendedEquip ? "Currently equipped" : "Recommended",
			hideRecommendedEquip: isHideRecommendedEquip
		};
	}
	function renderShowroomPanelBody(data, options = {}) {
		const hydrateBanner = options.isHydrating ? renderHydrateBanner("Updating in the background…") : "";
		const summary = compactLoadoutSummary(data);
		return `
    <div class="ao-heading">Artifact Optimizer</div>
    ${renderCredits({
			compact: true,
			...data.asceUpdatedAt !== void 0 && { asceUpdatedAt: data.asceUpdatedAt }
		})}
    ${hydrateBanner}
    <div class="ao-row"><strong>${summary.label}:</strong> ${wrapArtifactNames(comboLabel(summary.combo))}</div>
    ${renderBreakdown(summary.combo)}
    ${renderVaultDiscountBlock(data.result)}
    ${renderShowroomEquipActions(data.result, {
			hideRecommendedEquip: summary.hideRecommendedEquip,
			allowAccountActions: areAccountActionsEnabled(data.settings)
		})}
  `;
	}
	function compactClaimAllBpButton(data) {
		const shouldWait = data.result.deferBattlePassClaims === true;
		if (!shouldShowBattlePassClaimAll(data.siteState.battlePass, shouldWait)) return "";
		const shouldSkipArpBoosts = shouldSkipArpInBattlePassClaimAll(data.siteState.battlePass, shouldWait);
		return `<button type="button" class="ao-claim-btn ao-secondary"${shouldSkipArpBoosts ? " data-skip-arp=\"1\"" : ""}${shouldSkipArpBoosts ? " title=\"Claims cosmetics/fragments only — leaves ARP Boosts until All-ARP% is equipped\"" : ""}>${battlePassClaimButtonLabel(shouldSkipArpBoosts, { compact: true })}</button>`;
	}
	function renderControlCenterPanelBody(data, options = {}) {
		const hydrateBanner = options.isHydrating ? renderHydrateBanner("Updating in the background…") : "";
		const summary = compactLoadoutSummary(data);
		const areActionsEnabled = areAccountActionsEnabled(data.settings);
		const equipButton = areActionsEnabled && !summary.hideRecommendedEquip ? "<button type=\"button\" id=\"ao-cc-equip\">Equip Recommended</button>" : "";
		const allArpButton = areActionsEnabled && data.result.allArpLoadout && (data.result.current?.allArpPct ?? 0) <= 0 ? "<button type=\"button\" id=\"ao-cc-equip-allarp\" class=\"ao-secondary\">Equip All-ARP%</button>" : "";
		const claimBpButton = areActionsEnabled ? compactClaimAllBpButton(data) : "";
		const actionsOffNote = areActionsEnabled ? "" : "<div class=\"ao-muted\">Account actions are off — enable in Open Full Panel.</div>";
		return `
    <div class="ao-heading">Artifact Optimizer</div>
    ${renderCredits({
			compact: true,
			...data.asceUpdatedAt !== void 0 && { asceUpdatedAt: data.asceUpdatedAt }
		})}
    ${hydrateBanner}
    ${renderActionPlan(summary.todos, {
			allowAccountActions: areActionsEnabled,
			trace: summary.trace
		})}
    ${renderSectionDivider()}
    <div class="ao-row"><strong>${summary.label}:</strong> ${wrapArtifactNames(comboLabel(summary.combo))}</div>
    ${renderBreakdown(summary.combo)}
    ${renderCooldownBlock(data.settings, data.snapshot?.slotLocks)}
    ${renderVaultDiscountBlock(data.result)}
    ${supplementalNotes(data.result.notes).map((note) => `<div class="ao-note">${wrapArtifactNames(note)}</div>`).join("")}
    ${actionsOffNote}
    <div class="ao-actions">
      ${equipButton}
      ${allArpButton}
      ${equipButton || allArpButton ? "<span class=\"ao-actions-sep\" aria-hidden=\"true\"></span>" : ""}
      ${claimBpButton}
      <button type="button" id="ao-cc-open" class="ao-secondary">Open Full Panel</button>
      <button type="button" id="ao-cc-artifacts" class="ao-secondary">Go to Artifacts</button>
      <button type="button" id="ao-cc-refresh" class="ao-secondary">Refresh</button>
    </div>
  `;
	}
	function ensureControlCenterHost() {
		const existing = document.querySelector(`#${CC_PANEL_ID}`);
		if (existing) {
			watchControlCenterHost(existing);
			return existing;
		}
		const panel = document.createElement("div");
		panel.id = CC_PANEL_ID;
		mountInlinePanelShadow(panel, renderPanelSkeleton());
		watchControlCenterHost(panel);
		return panel;
	}
	function ensureShowroomHost() {
		const existing = document.querySelector(`#${INLINE_ID}`);
		if (existing) {
			watchShowroomHost(existing);
			return existing;
		}
		const panel = document.createElement("div");
		panel.id = INLINE_ID;
		mountInlinePanelShadow(panel, renderPanelSkeleton());
		watchShowroomHost(panel);
		return panel;
	}
	async function refreshPanelFromLivePage(panel, generation, paint) {
		if (isControlCenterPage()) {
			await waitForControlCenterDocument();
			if (!isPanelGenerationCurrent(panel, generation)) return;
			insertControlCenterHost(panel);
		} else if (isArtifactsShowroomPage()) {
			await waitForShowroomDocument();
			if (!isPanelGenerationCurrent(panel, generation)) return;
			insertShowroomHost(panel);
		} else if (isAchievementsPage()) {
			await waitForAchievementsDocument();
			await waitForAchievementsMount();
			if (!isPanelGenerationCurrent(panel, generation)) return;
			insertAchievementsHost(panel);
		} else return;
		const live = await gatherData({ remote: false });
		if (!isPanelGenerationCurrent(panel, generation)) return;
		paint(live, false);
	}
	function formatPanelLoadError(error) {
		return error instanceof Error ? error.message : String(error);
	}
	function scheduleHeavyAchievementAutomations(isForce) {
		runDeferredHeavyAchievementAutomations({ isForce }).catch((error) => {
			console.warn("[Achievements] deferred heavy automations failed", error);
		});
	}
	async function fillPanelFromCacheThenHydrate(panel, generation, paint, options = {}) {
		try {
			if (options.force === true) {
				const cached = gatheredCache.current ?? await gatherData({ remote: false });
				if (!isPanelGenerationCurrent(panel, generation)) return;
				paint(cached, true);
				scheduleHeavyAchievementAutomations(true);
				const hydrated = await hydrateGatheredData({ force: true });
				if (!isPanelGenerationCurrent(panel, generation)) return;
				paint(hydrated, false);
				armAutoEquipFromPaintedGather(hydrated);
				return;
			}
			const cached = await gatherData({ remote: false });
			if (!isPanelGenerationCurrent(panel, generation)) return;
			const shouldHydrate = requiresBackgroundHydrate(cached, options) || await requiresSeasonChangeHydrate(cached.siteState);
			paint(cached, shouldHydrate);
			scheduleHeavyAchievementAutomations(false);
			let liveSettled;
			await refreshPanelFromLivePage(panel, generation, (data, isHydrating) => {
				paint(data, shouldHydrate || isHydrating);
				if (!shouldHydrate && !isHydrating) liveSettled = data;
			});
			if (!shouldHydrate) {
				armAutoEquipFromPaintedGather(liveSettled ?? cached);
				return;
			}
			const hydrated = await hydrateGatheredData(options);
			if (!isPanelGenerationCurrent(panel, generation)) return;
			paint(hydrated, false);
			armAutoEquipFromPaintedGather(hydrated);
		} catch (error) {
			console.error("[AWA Toolkit] Failed to load recommendations", error);
			if (!isPanelGenerationCurrent(panel, generation)) return;
			replaceInlinePanelBody(panel, renderPanelError(formatPanelLoadError(error)));
		}
	}
	function renderShowroomLoadoutButton(options) {
		if (!options.combo) return "";
		const names = comboLabel(options.combo);
		if (options.allowAccountActions) {
			const className = options.isPrimary === true ? "" : " class=\"ao-secondary\"";
			return `<button type="button" id="${options.id}"${className} title="${escapeHtml(names)}">Equip ${escapeHtml(options.role)}</button>`;
		}
		return `<button type="button" id="${options.id}" class="ao-secondary ao-loadout-preview">${escapeHtml(options.role)}: ${wrapArtifactNames(names)}</button>`;
	}
	function renderShowroomEquipActions(result, options = {}) {
		const areActionsEnabled = options.allowAccountActions === true;
		const recommended = options.hideRecommendedEquip ? "" : renderShowroomLoadoutButton({
			id: "ao-inline-equip",
			role: "Recommended",
			combo: result.best,
			allowAccountActions: areActionsEnabled,
			isPrimary: true
		});
		const allArp = renderShowroomLoadoutButton({
			id: "ao-inline-equip-allarp",
			role: "All-ARP%",
			combo: result.allArpLoadout,
			allowAccountActions: areActionsEnabled
		});
		const monthlyMeta = renderShowroomLoadoutButton({
			id: "ao-inline-equip-monthly",
			role: "Monthly META",
			combo: result.monthlyMetaLoadout,
			allowAccountActions: areActionsEnabled
		});
		const market = renderShowroomLoadoutButton({
			id: "ao-inline-equip-market",
			role: "Market Discount",
			combo: result.marketDiscountLoadout,
			allowAccountActions: areActionsEnabled
		});
		return `
    <div class="ao-actions">
      ${recommended}
      ${allArp}
      ${monthlyMeta}
      ${market}
      ${[
			recommended,
			allArp,
			monthlyMeta,
			market
		].some((html) => html.length > 0) ? "<span class=\"ao-actions-sep\" aria-hidden=\"true\"></span>" : ""}
      <button type="button" id="ao-inline-open" class="ao-secondary">Open Full Panel</button>
    </div>
  `;
	}
	async function injectShowroomPanel(options = {}) {
		if (!isArtifactsShowroomPage()) return;
		ensureOptimizerStyles();
		const panel = ensureShowroomHost();
		if (panel.dataset.aoReady === "1" && options.force !== true) return;
		const generation = bumpPanelGeneration(panel);
		const paint = (data, isHydrating) => {
			replaceInlinePanelBody(panel, renderShowroomPanelBody(data, { isHydrating }));
			bindShowroomPanelActions(panel, data);
			bindVaultDiscountActions(panelTree(panel), () => {
				injectShowroomPanel({ force: true });
			});
		};
		await fillPanelFromCacheThenHydrate(panel, generation, paint, options);
		if (isPanelGenerationCurrent(panel, generation)) panel.dataset.aoReady = "1";
	}
	function paintControlCenterPanel(panel, data, isHydrating) {
		replaceInlinePanelBody(panel, renderControlCenterPanelBody(data, { isHydrating }));
		const tree = panelTree(panel);
		bindInlinePanelActions(panel, data, {
			equipId: "ao-cc-equip",
			openId: "ao-cc-open"
		});
		bindEquipTodoButtons(tree, data.result, data.settings);
		tree.querySelector("#ao-cc-equip-allarp")?.addEventListener("click", () => {
			confirmAndApplyCombo(data.result.allArpLoadout, data.result.current, data.settings, "All-ARP%", { result: data.result });
		});
		bindUpgradeButtons(tree, () => Promise.resolve());
		bindClaimAllButtons(tree);
		bindOpenTwitchButtons(tree);
		bindVaultDiscountActions(tree, () => {
			injectControlCenterPanel({ force: true });
		});
		tree.querySelector("#ao-cc-artifacts")?.addEventListener("click", () => {
			location.assign("/user-artifacts-room");
		});
		tree.querySelector("#ao-cc-refresh")?.addEventListener("click", () => {
			injectControlCenterPanel({ force: true });
		});
	}
	function ensureControlCenterAchievementsHost(isHelperEnabled = false) {
		if (!isHelperEnabled) {
			document.querySelector(`#${ACH_PANEL_ID}`)?.remove();
			return;
		}
		const existing = document.querySelector(`#${ACH_PANEL_ID}`);
		if (existing) {
			watchControlCenterAchievementsHost(existing);
			return existing;
		}
		const panel = document.createElement("div");
		panel.id = ACH_PANEL_ID;
		mountInlinePanelShadow(panel, renderPanelSkeleton("Loading achievements…"));
		watchControlCenterAchievementsHost(panel);
		return panel;
	}
	function renderControlCenterAchievementsBody(data, options = {}) {
		if (!areAchievementsEnabled(data.settings)) return "";
		return `
    ${options.isHydrating ? renderHydrateBanner("Updating in the background…") : ""}
    ${renderAchievementsControlBlock({
			isHelperEnabled: true,
			snapshot: data.achievements,
			settings: data.achievementSettings,
			cooldowns: data.achievementCooldowns
		})}
    <div class="ao-actions">
      <button type="button" id="ao-cc-achievements" class="ao-secondary">Go to Achievements</button>
      <button type="button" id="ao-cc-ach-refresh" class="ao-secondary">Refresh</button>
    </div>
  `;
	}
	async function refreshControlCenterAchievements() {
		await ensureAchievementSnapshot({
			force: true,
			isUserRefresh: true
		});
		await injectControlCenterPanel({ force: true });
	}
	function paintControlCenterAchievementsPanel(panel, data, isHydrating) {
		if (!areAchievementsEnabled(data.settings)) {
			panel.remove();
			return;
		}
		replaceInlinePanelBody(panel, renderControlCenterAchievementsBody(data, { isHydrating }));
		const tree = panelTree(panel);
		bindAchievementOpenButtons(tree, refreshControlCenterAchievements);
		tree.querySelector("#ao-cc-achievements")?.addEventListener("click", () => {
			const href = resolveAchievementsUrl(data.achievements?.username);
			if (!href) {
				showAoToast("Open your profile achievements once so we know your username.");
				return;
			}
			location.assign(href);
		});
		tree.querySelector("#ao-cc-ach-refresh")?.addEventListener("click", () => {
			refreshControlCenterAchievements();
		});
	}
	function syncControlCenterFromGathered() {
		if (!isControlCenterPage() || !gatheredCache.current) return;
		const panel = document.querySelector(`#${CC_PANEL_ID}`);
		if (!panel?.shadowRoot) return;
		const data = gatheredCache.current;
		paintControlCenterPanel(panel, data, false);
		const achPanel = ensureControlCenterAchievementsHost(areAchievementsEnabled(data.settings));
		if (achPanel?.shadowRoot) paintControlCenterAchievementsPanel(achPanel, data, false);
	}
	async function injectControlCenterPanel(options = {}) {
		if (!isControlCenterPage()) return;
		ensureOptimizerStyles();
		const panel = ensureControlCenterHost();
		if (panel.dataset.aoReady === "1" && options.force !== true) return;
		const generation = bumpPanelGeneration(panel);
		const paint = (data, isHydrating) => {
			paintControlCenterPanel(panel, data, isHydrating);
			if (!isPanelGenerationCurrent(panel, generation)) return;
			const achPanel = ensureControlCenterAchievementsHost(areAchievementsEnabled(data.settings));
			if (!achPanel) return;
			paintControlCenterAchievementsPanel(achPanel, data, isHydrating);
			achPanel.dataset.aoReady = "1";
		};
		await fillPanelFromCacheThenHydrate(panel, generation, paint, options);
		if (!isPanelGenerationCurrent(panel, generation)) return;
		panel.dataset.aoReady = "1";
	}
	async function reloadOptimizerFromCache() {
		const ccPanel = document.querySelector(`#${CC_PANEL_ID}`);
		if (ccPanel) delete ccPanel.dataset.aoReady;
		const showroomPanel = document.querySelector(`#${INLINE_ID}`);
		if (showroomPanel) delete showroomPanel.dataset.aoReady;
		const achPanel = document.querySelector(`#${ACH_PANEL_ID}`);
		if (achPanel) delete achPanel.dataset.aoReady;
		await injectControlCenterPanel();
		await injectShowroomPanel();
		await injectAchievementsPanel();
		await document.querySelector(`#${MODAL_ID}`)?.__aoRefresh?.({ remote: true });
	}
	function bindShowroomPanelActions(panel, data) {
		const tree = panelTree(panel);
		const areActionsEnabled = areAccountActionsEnabled(data.settings);
		const bindLoadoutButton = (id, combo, label) => {
			tree.querySelector(id)?.addEventListener("click", () => {
				if (areActionsEnabled) {
					confirmAndApplyCombo(combo, data.result.current, data.settings, label);
					return;
				}
				showLoadoutPreview(combo, label);
			});
		};
		bindLoadoutButton("#ao-inline-equip", data.result.best, "recommended");
		bindLoadoutButton("#ao-inline-equip-allarp", data.result.allArpLoadout, "All-ARP%");
		bindLoadoutButton("#ao-inline-equip-monthly", data.result.monthlyMetaLoadout, "monthly META");
		bindLoadoutButton("#ao-inline-equip-market", data.result.marketDiscountLoadout, "market discount");
		tree.querySelector("#ao-inline-open")?.addEventListener("click", () => {
			openOptimizerModal();
		});
	}
	function bindInlinePanelActions(panel, data, ids = DEFAULT_INLINE_PANEL_IDS) {
		const tree = panelTree(panel);
		tree.querySelector(`#${ids.equipId}`)?.addEventListener("click", () => {
			confirmAndApplyLoadout(data.result, data.settings);
		});
		tree.querySelector(`#${ids.openId}`)?.addEventListener("click", () => {
			openOptimizerModal();
		});
	}
	function renderBattlePassClaimBarBody() {
		const live = scrapeBattlePassFromDocument(document);
		const cached = gatheredCache.current;
		const battlePass = live ?? cached?.siteState.battlePass;
		const claimButtonCount = listBattlePassClaimButtons().length;
		const count = live?.readyToClaim ?? (claimButtonCount > 0 ? claimButtonCount : battlePass?.readyToClaim ?? 0);
		if (count <= 0) return `
      <div class="ao-heading">Battle Pass</div>
      <div class="ao-muted">No rewards waiting to claim</div>
    `;
		const shouldWait = cached === void 0 ? (battlePass?.readyToClaimArp ?? 0) > 0 : cached.result.deferBattlePassClaims === true;
		const shouldShowClaimAll = shouldShowBattlePassClaimAll(battlePass, shouldWait);
		const shouldSkipArpBoosts = shouldSkipArpInBattlePassClaimAll(battlePass, shouldWait);
		const skipArp = shouldSkipArpBoosts ? " data-skip-arp=\"1\"" : "";
		const areActionsEnabled = cached !== void 0 && areAccountActionsEnabled(cached.settings);
		let claimButton = "<div class=\"ao-muted\">Wait to claim ARP Boosts until All-ARP% is equipped</div>";
		if (shouldShowClaimAll && areActionsEnabled) claimButton = `<div class="ao-actions"><button type="button" class="ao-claim-btn"${skipArp}>${battlePassClaimButtonLabel(shouldSkipArpBoosts)}</button></div>`;
		else if (shouldShowClaimAll) claimButton = "";
		return `
    <div class="ao-heading">Battle Pass</div>
    <div class="ao-row"><strong>${count} ready to claim</strong></div>
    ${claimButton}
  `;
	}
	async function paintBattlePassClaimBar() {
		if (!gatheredCache.current) await gatherData({ remote: false });
		const panel = document.querySelector(`#${BP_CLAIM_BAR_ID}`);
		if (!panel?.shadowRoot) return;
		replaceInlinePanelBody(panel, renderBattlePassClaimBarBody());
		bindClaimAllButtons(panelTree(panel));
	}
	function injectBattlePassClaimBar() {
		ensureOptimizerStyles();
		let panel = document.querySelector(`#${BP_CLAIM_BAR_ID}`);
		if (!panel) {
			panel = document.createElement("div");
			panel.id = BP_CLAIM_BAR_ID;
			mountInlinePanelShadow(panel, renderBattlePassClaimBarBody());
		}
		insertControlCenterHost(panel);
		bindClaimAllButtons(panelTree(panel));
	}
	function ensureAchievementsHost() {
		const existing = document.querySelector(`#${ACH_PANEL_ID}`);
		if (existing) {
			watchAchievementsHost(existing);
			return existing;
		}
		const panel = document.createElement("div");
		panel.id = ACH_PANEL_ID;
		mountInlinePanelShadow(panel, renderPanelSkeleton("Loading achievements…"));
		watchAchievementsHost(panel);
		return panel;
	}
	function renderAchievementsPageBody(data, options = {}) {
		const hydrateBanner = options.isHydrating ? renderHydrateBanner("Updating in the background…") : "";
		const isEnabled = areAchievementsEnabled(data.settings);
		const helperSwitch = `<div class="ao-notify">${renderAchievementHelperSwitch(isEnabled)}</div>`;
		const autoControls = areAchievementAutomationsEnabled(data.achievementSettings) ? renderAchievementAutoControls(data.achievementSettings) : "";
		return `
    <div class="ao-heading">Achievements helper</div>
    ${hydrateBanner}
    ${helperSwitch}
    ${isEnabled ? `${autoControls}
    ${renderAchievementsPanel({
			snapshot: data.achievements,
			settings: data.achievementSettings,
			isEnabled: true,
			cooldowns: data.achievementCooldowns
		})}` : "<div class=\"ao-muted\">Turn on Achievements helper above to track progress here.</div>"}
    <div class="ao-actions">
      <button type="button" id="ao-ach-open" class="ao-secondary">Open Full Panel</button>
      <button type="button" id="ao-ach-refresh" class="ao-secondary">Refresh</button>
    </div>
  `;
	}
	async function repaintAchievementsPanelSettings() {
		const panel = document.querySelector(`#${ACH_PANEL_ID}`);
		if (!panel?.shadowRoot) return;
		paintAchievementsPanel(panel, await gatherData({ remote: false }), false);
	}
	function paintAchievementsPanel(panel, data, isHydrating) {
		replaceInlinePanelBody(panel, renderAchievementsPageBody(data, { isHydrating }));
		const tree = panelTree(panel);
		tree.querySelector("#ao-ach-open")?.addEventListener("click", () => {
			openOptimizerModal();
		});
		tree.querySelector("#ao-ach-refresh")?.addEventListener("click", () => {
			injectAchievementsPanel({ force: true });
		});
		bindAchievementOpenButtons(tree, () => injectAchievementsPanel({ force: true }));
		bindAchievementHelperSwitch(tree, () => repaintAchievementsPanelSettings());
		bindAchievementAutomationSwitches(tree, () => repaintAchievementsPanelSettings());
	}
	async function injectAchievementsPanel(options = {}) {
		if (!isAchievementsPage()) return;
		ensureOptimizerStyles();
		await waitForAchievementsMount();
		const panel = ensureAchievementsHost();
		if (panel.dataset.aoReady === "1" && options.force !== true) return;
		const generation = bumpPanelGeneration(panel);
		const paint = (data, isHydrating) => {
			paintAchievementsPanel(panel, data, isHydrating);
		};
		await fillPanelFromCacheThenHydrate(panel, generation, paint, options);
		if (isPanelGenerationCurrent(panel, generation)) panel.dataset.aoReady = "1";
	}
	function initArtifactOptimizer() {
		ensureOptimizerStyles();
		watchOptimizerMenuButton();
		initTwitchQuestTitleInject();
		Promise.resolve().then(() => (init_debugTrace_BkCxnYrb(), debugTrace_BkCxnYrb_exports)).then(({ installDebugActionTraceConsole }) => {
			installDebugActionTraceConsole();
		});
		if (isControlCenterPage()) {
			ensureControlCenterHost();
			injectControlCenterPanel();
			watchControlCenterPage(async (state) => {
				await applyAsceCommunityHours(state);
				await saveSiteState(state);
				const data = await gatherData({ remote: false });
				const panel = document.querySelector(`#${CC_PANEL_ID}`);
				if (panel?.shadowRoot) paintControlCenterPanel(panel, data, false);
				const achPanel = ensureControlCenterAchievementsHost(areAchievementsEnabled(data.settings));
				if (achPanel?.shadowRoot) paintControlCenterAchievementsPanel(achPanel, data, false);
				armAutoEquipFromPaintedGather(data);
			});
		} else if (isArtifactsShowroomPage()) {
			ensureShowroomHost();
			injectShowroomPanel();
		} else if (isAchievementsPage()) {
			ensureAchievementsHost();
			injectAchievementsPanel();
		} else if (isSiteStatePage()) {
			if (location.pathname.includes("/battle-pass")) {
				injectBattlePassClaimBar();
				watchBattlePassPage(async (state) => {
					await applyAsceCommunityHours(state);
					await saveSiteState(state);
					await paintBattlePassClaimBar();
				});
				(async () => {
					await waitForBattlePassDocument();
					await paintBattlePassClaimBar();
					await consumePendingBattlePassClaimAll();
					await paintBattlePassClaimBar();
				})();
			} else if (location.pathname.includes("/arp-log")) watchArpLogPage(async (state) => {
				await applyAsceCommunityHours(state);
				await saveSiteState(state);
			});
			else if (location.pathname.includes("/steam/community-event")) watchCommunityEventPage(async (state) => {
				await applyAsceCommunityHours(state);
				await saveSiteState(state);
			});
			else if (location.pathname.includes("/game-vault") || location.pathname.includes("/marketplace/game-vault")) watchGameVaultPage(async (state) => {
				await applyAsceCommunityHours(state);
				await saveSiteState(state);
			});
			else if (location.pathname.includes("/marketplace") && !location.pathname.includes("/game-vault")) watchMarketplaceFragmentsPage(async (state) => {
				await applyAsceCommunityHours(state);
				await saveSiteState(state);
			});
			else if (/\/steam\/quests\/.+/.test(location.pathname)) watchSteamQuestDetailPage(async (state) => {
				await applyAsceCommunityHours(state);
				await saveSiteState(state);
			});
			else (async () => {
				const state = await refreshSiteStateFromPage();
				await applyAsceCommunityHours(state);
				await saveSiteState(state);
			})();
		}
		createOptimizerModal();
		warmNotificationSchedule();
	}
	var SETTINGS_KEY$1, HOURS_PER_DAY, MS_PER_HOUR$1, COOLDOWN_MS, DEFAULT_TWITCH_TITLE_PREFER_PATTERN, TWITCH_PICK_RULES, DEFAULT_TWITCH_PICK_RULE_ORDER, TWITCH_PICK_RULE_LABELS, NOTIFICATION_TYPE_KEYS, NOTIFICATION_TYPE_COPY, DEFAULT_NOTIFICATION_TYPES, DEFAULT_ACTIVITIES, defaultArtifactSettings, STUCK_SLOT_LOCK_HINT, SLOT_POSITIONS$1, CREDIT_SOURCES, ArtifactTier, ARTIFACT_TIERS, TIER_LABELS, FRAGMENT_COST_TO_TIER, ArtifactEffectType, ARTIFACTS, TIER_NAME_ALIASES, ARTIFACT_SETS, BASE_ACTIVITY, MONTHLY_CATEGORY_USES, MONTHLY_ARP_FOR_PCT, END_GAME_HPC_UPGRADE_ORDER, END_GAME_NO_HPC_UPGRADE_ORDER, NEW_GAME_UPGRADE_ORDER, END_GAME_HPC_STANDING, END_GAME_NO_HPC_STANDING, NEW_GAME_STANDING, MS_PER_DAY$1, MS_PER_MINUTE, MS_PER_HOUR, MS_PER_DAY, TWITCH_MS_PER_ARP, STEAM_FREE_CACHE_KEY, STEAM_FREE_TTL_PERMANENT_MS, STEAM_FREE_TTL_PRICE_MS, STEAM_FREE_TTL_ERROR_MS, STEAM_LIBRARY_PENDING_HINT, inflightLookup$1, ARP_LOG_ROW_SELECTOR, ARP_LOG_AFTER_ROWS_SELECTOR, ARP_LOG_DATE_RE, ARP_LOG_AMOUNT_RE, ARP_LOG_TOGGLE_RE, ARP_LOG_UNSEEN_SCRAPED_AT, BATTLE_PASS_SEASON_RE, BATTLE_PASS_SEASON_LOOKAHEAD, BATTLE_PASS_PATH_CACHE_MS, battlePassPathCache, BATTLE_PASS_ENDS_RE, LIVE_SCRAPE_CLAIM_RESURRECT_MS, CLAIM_QUEUE_GAP_MS, claimEndpointCache, battlePassLiveWait, BP_VISIT_AT_KEY, BP_LIVE_SCRAPE_KEY, STEAM_QUEST_ELIGIBILITY_RECHECK_MS, STEAM_QUEST_STATUS_ID_PREFIX, STEAM_LIBRARY_SYNC_LABEL, STEAM_OWNERSHIP_DENIAL, COMMUNITY_SAMPLE_MAX, COMMUNITY_SAMPLE_VISIT_MIN_GAP_MS, COMMUNITY_HOURS_REMOTE_SAMPLE_MIN_MS, COMMUNITY_RATE_MIN_SPAN_MS, COMMUNITY_RATE_WINDOW_MS, COMMUNITY_TREND_WINDOW_MS, COMMUNITY_TREND_HALF_MIN_MS, COMMUNITY_RATIO_MIN, COMMUNITY_RATIO_MAX, COMMUNITY_DECAY_TRUST, COMMUNITY_RATIO_FLAT_EPS, COMMUNITY_MAX_HOURS_PER_DAY, CHECK_ICON_SELECTOR, LOCK_ICON_SELECTOR, DAILY_QUEST_STATUS_SELECTORS, HEADER_NAME, CONTROL_CENTER_WIDGET, MONTHLY_VAULT_CLAIM_USED_RE, VAULT_CLAIMED_BADGE_RE, VAULT_CLAIM_ACTION_RE, VAULT_CARD_SELECTORS, FRAGMENT_CARD_SELECTORS, CLAIMED_RE, OUT_OF_STOCK_RE, SITE_STATE_KEY, DEFAULT_CAPS, UTC_DAILY_END_BUFFER_MS, MODAL_ID, INLINE_ID, CC_PANEL_ID, ACH_PANEL_ID, BP_CLAIM_BAR_ID, STYLE_ID$1, BACKDROP_ID, DIALOG_ID, TWITCH_SETTINGS_ID, TOAST_ID, WORKING_TOAST_ID, ARTIFACT_TIP_ID, TOAST_MS, MODAL_LAYOUT, BACKDROP_LAYOUT, dialogState, ACCOUNT_ACTIONS_OFF_MESSAGE, ACHIEVEMENT_AUTOMATION_KEYS, ACHIEVEMENT_AUTOMATION_COPY, FAQ_PATH, HIVE_PATH, NEWS_PATH, VIDEOS_PATH, RELAY_PATH, GAME_VAULT_PATH$1, PROFILE_PATH, ACHIEVEMENTS, ACHIEVEMENT_BY_TITLE, RELAY_CREATE_PATH, RELAY_POST_CONTENT, RELAY_STEP_DELAY_MS, RELAY_CREATE_COOLDOWN_MS, RelayCreateRateLimitedError, RELAY_POST_UUID, RELAY_POST_THRESHOLDS, VISIT_BATCH_BUDGET_MS, VISIT_PATH_HISTORY_CAP, RELAY_REACT_CREATE_PATH, RELAY_REACT_EMOJI, RELAY_REACT_TAG, RELAY_REACT_DELAY_MS, RELAY_REACT_RATE_LIMIT_BACKOFF_MS, RELAY_REACT_THRESHOLDS, SETTINGS_KEY, COOLDOWNS_KEY, DEFAULT_AUTOMATIONS, defaultAchievementSettings, SNAPSHOT_KEY$1, FORCE_REFRESH_COOLDOWN_MS$1, IFRAME_TIMEOUT_MS, IFRAME_SETTLE_MS$1, PERSONALIZATION_PATH, AUTOMATION_VISIT_TIMEOUT_MS, AUTOMATION_BATCH_BUDGET_MS, NOT_EARNED_PATTERN, COUNT_MARKER, CARD_SELECTOR, MIN_FRESH_ITEM_COUNT, profileCosmeticsLock, relayPostsLock, RELAY_REACT_WORKING_KIND, relayReactionsLock, deferredHeavyAutomationsLock, KIND_RANK, CHAIN_RANK, lifetimeArpPolicy, TIME_ON_SITE_DURATION_MS$2, BP_CLAIM_BUFFER_MS, deferBattlePassCache, steamQuests, dailyQuests, watchTwitch, TIME_ON_SITE_DURATION_MS$1, ACTIVITIES, BOOST_THEN_FLATS_LUMP_KEYS, UPGRADE_PATH_MAX, VAULT_PRIORITY_DISCOUNT_PCT, lifetimeArpArtifactPolicy, marketplaceDiscountArtifactPolicy, gameVaultDiscountArtifactPolicy, BREAKDOWN_LABELS$1, ACTIVITY_TODO_RULES, UTC_DAILY_KEYS, TIME_ON_SITE_DURATION_MS, STEAM_WEEK_MS, PLAN_PROVIDERS, EMPTY_TODO, boundTipRoots, DECIDED_BY_PHRASE, MAX_ACTION_TODOS, MAX_INFORM_TODOS, BORDER_GROUPS, AVATAR_GROUPS, ABOUT_ME_ID, defaultSettings, FILTER_MODES, BACKUP_VALUE_KEYS, UCF_READING_KEY, UCF_TABLES_KEY, ACHIEVEMENT_COOLDOWNS_KEY, SLOT_POSITIONS, ISO_DATE_PREFIX_LENGTH, JSON_INDENT_SPACES, ACHIEVEMENT_DATE_KEYS, ACHIEVEMENT_MAX_NUMBER_KEYS, ACHIEVEMENT_PATH_KEYS, ASCE_CACHE_KEY, ASCE_HOURS_URL, ASCE_CONFIG_URL, ASCE_CACHE_TTL_MS, ASCE_ERROR_TTL_MS, ASCE_SAMPLE_MAX, FETCH_TIMEOUT_MS, inflightLookup, ASCE_TIMESTAMP_RE, SNAPSHOT_KEY, USER_ARTIFACTS_ROOM_PATH, CATEGORY_TO_GROUP, TWITCH_CLIENT_ID, TWITCH_SCOPES, TWITCH_ID_BASE, TWITCH_API_BASE, TWITCH_HIVE_TEAM, TWITCH_NEXUS_TEAM, TWITCH_FETCH_TIMEOUT_MS, TWITCH_MANUAL_REFRESH_MIN_AGE_MS, TWITCH_MANUAL_REFRESH_COOLDOWN_MS, HelixHttpError, AUTH_KEY, REFRESH_SKEW_MS, FOLLOWS_CACHE_KEY, FOLLOWS_TTL_MS, BATCH_SIZE, TITLE_CACHE_KEY, TITLE_CACHE_TTL_MS, titleCache, QUESTS_PATH, TWITCH_HOST$1, DOUBLE_ARP_GROUPS, TEAMS_CACHE_KEY, manualRefreshGate, TITLE_ATTR, GAME_ATTR, FOLLOWING_ATTR, AUTH_HOST_ID, TWITCH_HOST, MISSING_HELIX_RETRY_MS, domWriteGate, missingInfoRetry, OFFICIAL_GIVEAWAYS_PATH, ESI_GIVEAWAY_PATH, MAX_ESI_PAGES, SHOW_GIVEAWAY_HREF, LISTING_PATH, IFRAME_WAIT_MS, IFRAME_SETTLE_MS, NOTIFY_LOG_KEY, NOTIFY_ICON, NOTIFY_TITLE, FIRED_KEEP_MS, ZOMBIE_MS, SHOWROOM_PATH, VAULT_PATH, CONTROL_CENTER_PATH$1, pendingTimers, notifyRuntime, NOTIFY_KINDS, GIVEAWAY_CHECK_MS, SEEN_GIVEAWAY_KEEP, STALE_MS, SLOT_LOCK_STALE_MS, ARP_LOG_STALE_MS, FORCE_REFRESH_COOLDOWN_MS, EQUIP_CONFIRM_RETRY_MS, BATTLE_PASS_STALE_MS, BATTLE_PASS_PENDING_STALE_MS, COMMUNITY_EVENT_PENDING_STALE_MS, CONTROL_CENTER_PATH, GAME_VAULT_PATH, MARKETPLACE_FRAGMENTS_PATH, ARP_LOG_PATH, QUEST_SETUP_PATH, ARP_LOG_MAX_ROWS, ARP_LOG_DEFAULT_DAYS, ARP_LOG_LIVE_EVENT_DAYS, BP_CLAIM_ALL_PENDING_KEY, BP_CLAIM_SKIP_ARP_VALUE, gatheredCache, SKELETON_BAR_WIDTHS, ACTIVITY_LABELS, BREAKDOWN_LABELS, DEFAULT_INLINE_PANEL_IDS;
	var init_panels_D96hZtRD = __esmMin((() => {
		init_client_D04v0D9J();
		SETTINGS_KEY$1 = "artifactOptimizerSettings";
		HOURS_PER_DAY = 24;
		MS_PER_HOUR$1 = 36e5;
		COOLDOWN_MS = HOURS_PER_DAY * MS_PER_HOUR$1;
		DEFAULT_TWITCH_TITLE_PREFER_PATTERN = "drops";
		TWITCH_PICK_RULES = [
			"preferred",
			"followed",
			"doubleArpTitle",
			"doubleArp",
			"title"
		];
		DEFAULT_TWITCH_PICK_RULE_ORDER = [...TWITCH_PICK_RULES];
		TWITCH_PICK_RULE_LABELS = {
			preferred: "Preferred list (top to bottom)",
			followed: "Followed (needs Connect)",
			doubleArpTitle: "2× ARP + title match",
			doubleArp: "2× ARP (Featured / Hive / Nexus)",
			title: "Title match"
		};
		NOTIFICATION_TYPE_KEYS = [
			"swap",
			"community",
			"vault",
			"giveaways"
		];
		NOTIFICATION_TYPE_COPY = {
			swap: {
				title: "Recommended swap",
				hint: "When a better loadout is waiting on a 24h lock — not every unlock."
			},
			community: {
				title: "Community Event",
				hint: "When community hours unlock pending ARP."
			},
			vault: {
				title: "Game Vault",
				hint: "When the vault opens or new games appear."
			},
			giveaways: {
				title: "New giveaways",
				hint: "Official Alienware key giveaways — not community giveaways."
			}
		};
		DEFAULT_NOTIFICATION_TYPES = {
			swap: true,
			community: true,
			vault: true,
			giveaways: true
		};
		DEFAULT_ACTIVITIES = {
			timeOnSite: {
				enabled: true,
				frequency: 1
			},
			steamQuests: {
				enabled: true,
				frequency: 1
			},
			watchTwitch: {
				enabled: true,
				frequency: 1
			},
			dailyCalendar: {
				enabled: true,
				frequency: 1
			},
			discordPoll: {
				enabled: true,
				frequency: 1
			},
			dailyQuests: {
				enabled: true,
				frequency: 1
			},
			steamCommunityEvent: {
				enabled: true,
				frequency: 1
			}
		};
		defaultArtifactSettings = {
			activities: { ...DEFAULT_ACTIVITIES },
			pendingVaultPurchaseArp: 0,
			manualArtifacts: [],
			preferScraped: true,
			slotCooldowns: [],
			preferredTwitchStreamers: [],
			blockedTwitchStreamers: [],
			twitchTitlePreferPattern: DEFAULT_TWITCH_TITLE_PREFER_PATTERN,
			twitchPickRuleOrder: [...DEFAULT_TWITCH_PICK_RULE_ORDER],
			utcDailyEndBufferHours: 1,
			browserNotifications: false,
			notificationTypes: { ...DEFAULT_NOTIFICATION_TYPES },
			allowAccountActions: false,
			autoEquipArtifacts: false,
			achievementsEnabled: false,
			marketplaceDiscountPriorityPending: false
		};
		STUCK_SLOT_LOCK_HINT = "Still stuck after Refresh? Upgrade a maxed artifact manually (Warrior Script) — 0 fragments";
		SLOT_POSITIONS$1 = [
			1,
			2,
			3
		];
		CREDIT_SOURCES = [
			{
				id: "megumin-tools",
				label: "Megumin's Tools",
				dateAccessed: "2026-11-23",
				url: "https://docs.google.com/spreadsheets/d/1VCzq6Trwc9T_wEsvTANpL7yy8FaJ6psSsKYn4O4riw8/edit?usp=sharing",
				links: [{
					label: "Artifact Upgrade C/P",
					url: "https://docs.google.com/spreadsheets/d/1VCzq6Trwc9T_wEsvTANpL7yy8FaJ6psSsKYn4O4riw8/edit?gid=1046753957#gid=1046753957"
				}, {
					label: "ARP Calculator",
					url: "https://docs.google.com/spreadsheets/d/1VCzq6Trwc9T_wEsvTANpL7yy8FaJ6psSsKYn4O4riw8/edit?gid=1289162159#gid=1289162159"
				}]
			},
			{
				id: "megumin-ucf-artifacts-info",
				label: "【Artifacts】Info",
				dateAccessed: "2026-11-23",
				url: "https://www.alienwarearena.com/ucf/show/2167784"
			},
			{
				id: "asce",
				label: "ASCE",
				url: "https://github.com/MarvashMagalli/ASCE"
			}
		];
		ArtifactTier = function(ArtifactTier) {
			ArtifactTier[ArtifactTier["Rust"] = 0] = "Rust";
			ArtifactTier[ArtifactTier["Bronze"] = 1] = "Bronze";
			ArtifactTier[ArtifactTier["Silver"] = 2] = "Silver";
			ArtifactTier[ArtifactTier["Gold"] = 3] = "Gold";
			ArtifactTier[ArtifactTier["Platinum"] = 4] = "Platinum";
			ArtifactTier[ArtifactTier["Interstellar"] = 5] = "Interstellar";
			return ArtifactTier;
		}({});
		ARTIFACT_TIERS = [
			0,
			1,
			2,
			3,
			4,
			5
		];
		TIER_LABELS = {
			[0]: "Rust",
			[1]: "Bronze",
			[2]: "Silver",
			[3]: "Gold",
			[4]: "Platinum",
			[5]: "Interstellar"
		};
		FRAGMENT_COST_TO_TIER = {
			[0]: 0,
			[1]: 2,
			[2]: 5,
			[3]: 10,
			[4]: 16,
			[5]: 25
		};
		ArtifactEffectType = function(ArtifactEffectType) {
			ArtifactEffectType["SteamQuests"] = "SteamQuests";
			ArtifactEffectType["WatchTwitch"] = "WatchTwitch";
			ArtifactEffectType["DailyCalendar"] = "DailyCalendar";
			ArtifactEffectType["TimeOnSite"] = "TimeOnSite";
			ArtifactEffectType["DiscordPoll"] = "DiscordPoll";
			ArtifactEffectType["MarketDiscountPct"] = "MarketDiscountPct";
			ArtifactEffectType["AllArpPct"] = "AllArpPct";
			ArtifactEffectType["CommunityPlaytimePct"] = "CommunityPlaytimePct";
			ArtifactEffectType["UsernameColor"] = "UsernameColor";
			ArtifactEffectType["None"] = "None";
			return ArtifactEffectType;
		}({});
		ARTIFACTS = [
			{
				id: "sylphin-fission-blade",
				category: "Weapon",
				tierNames: [
					"Broken Sylphin Fission Blade",
					"Basic Sylphin Fission Blade",
					"Extended Sylphin Fission Blade",
					"Sylphin Fission Blade Mk1",
					"Sylphin Fission Blade Mk3",
					"Kylorf's Sylphin Fission Blade"
				],
				effects: [
					1,
					2,
					4,
					6,
					8,
					12
				],
				effectType: "SteamQuests",
				effectUnit: "flat"
			},
			{
				id: "pn295",
				category: "Tech",
				tierNames: [
					"Pn295 Unstable",
					"Pn295 Controlled",
					"Pn295 Fusion",
					"Pn295 Alloy",
					"Slyphin Battle Armor",
					"Pn295 Collapsed Star"
				],
				effects: [
					1,
					2,
					4,
					7,
					10,
					15
				],
				effectType: "WatchTwitch",
				effectUnit: "flat"
			},
			{
				id: "light-warping",
				category: "Language",
				tierNames: [
					"Rudimentary Light Warping",
					"Simplistic Light Warping",
					"Phase Light Warping",
					"Bonded Phase Light Warping",
					"PLW Conduit RX13",
					"Light Warp Forerunners"
				],
				effects: [
					-.01,
					-.03,
					-.05,
					-.08,
					-.1,
					-.15
				],
				effectType: "MarketDiscountPct",
				effectUnit: "pct"
			},
			{
				id: "herkow-plasma-chamber",
				category: "Power",
				tierNames: [
					void 0,
					void 0,
					void 0,
					"H`erkow Plasma Chamber",
					"H`erkow Control Center",
					"H`erkow Orb Reactor"
				],
				effects: [
					void 0,
					void 0,
					void 0,
					.1,
					.15,
					.25
				],
				effectType: "AllArpPct",
				effectUnit: "pct"
			},
			{
				id: "them",
				category: "Power",
				tierNames: [
					"*** THEM ***",
					"*** THEM CONTAINED ***",
					"*** THEM ESCAPED ***",
					void 0,
					void 0,
					void 0
				],
				effects: [
					-.2,
					-.25,
					-.25,
					void 0,
					void 0,
					void 0
				],
				effectType: "AllArpPct",
				effectUnit: "pct"
			},
			{
				id: "herkow-warrior-script",
				category: "Weapon",
				tierNames: [
					"H`erkow Warrior Script",
					void 0,
					void 0,
					void 0,
					void 0,
					void 0
				],
				effects: [
					1,
					void 0,
					void 0,
					void 0,
					void 0,
					void 0
				],
				effectType: "SteamQuests",
				effectUnit: "flat"
			},
			{
				id: "scion-of-the-light",
				category: "Tech",
				tierNames: [
					"Scion of the Light",
					"Scion of the Light: 2nd Sighting",
					void 0,
					void 0,
					void 0,
					void 0
				],
				effects: [
					1,
					2,
					void 0,
					void 0,
					void 0,
					void 0
				],
				effectType: "WatchTwitch",
				effectUnit: "flat"
			},
			{
				id: "mysterious-text",
				category: "Language",
				tierNames: [
					"Mysterious Text",
					"Mysterious Text Decipher",
					void 0,
					void 0,
					void 0,
					void 0
				],
				effects: [
					-.01,
					-.02,
					void 0,
					void 0,
					void 0,
					void 0
				],
				effectType: "MarketDiscountPct",
				effectUnit: "pct"
			},
			{
				id: "chai-stones",
				category: "Precious Gems",
				tierNames: [
					"Chai Stones - Raw",
					"Chai Stones - Unprocessed",
					"Chai Stones - Processed",
					"The Stone of Cromcote`",
					"H`erkow Fertility Stone",
					"Chai Stone H`erkow Display"
				],
				effects: [
					1,
					2,
					3,
					4,
					5,
					6
				],
				effectType: "DailyCalendar",
				effectUnit: "flat"
			},
			{
				id: "herkow-fertility-robes",
				category: "Clothing",
				tierNames: [
					void 0,
					void 0,
					void 0,
					"H`erkow Fertility Robes",
					void 0,
					void 0
				],
				effects: [
					void 0,
					void 0,
					void 0,
					"Pink",
					void 0,
					void 0
				],
				effectType: "UsernameColor",
				effectUnit: "cosmetic"
			},
			{
				id: "pn295-unstable-battery",
				category: "Weapon",
				tierNames: [
					"Pn 295 Unstable Battery",
					"Pn 295 Stable Battery",
					"Pn 295 Contained Battery",
					"Pn 295 Battery Amplifier",
					"Pn 295 Cruiser Class Battery Amplifier",
					"Pn 295 Recycler"
				],
				effects: [
					2,
					4,
					6,
					8,
					10,
					15
				],
				effectType: "SteamQuests",
				effectUnit: "flat"
			},
			{
				id: "zorathian-cosmotheque",
				category: "Knowledge",
				tierNames: [
					void 0,
					"Zorathian Cosmotheque",
					"Zorathian Data Mine",
					"5th Dimensional Data",
					"Crystalline Quantum Shelving",
					"Zorathian Library"
				],
				effects: [
					void 0,
					1,
					2,
					3,
					4,
					5
				],
				effectType: "DiscordPoll",
				effectUnit: "flat"
			},
			{
				id: "flux",
				category: "Social",
				tierNames: [
					"Flux",
					"Advanced Flux",
					"Spocot Board",
					"Spocot Flux Epoc",
					"Spocot Flux Final",
					"Spocot Flux Champion"
				],
				effects: [
					.05,
					.1,
					.2,
					.3,
					.4,
					.5
				],
				effectType: "CommunityPlaytimePct",
				effectUnit: "pct"
			},
			{
				id: "bali-arches",
				category: "Architecture",
				tierNames: [
					void 0,
					"Ba'li Arches",
					"Northop Arches",
					"Golden Arches",
					"Apotho Arches",
					"Eye of the Night"
				],
				effects: [
					void 0,
					1,
					2,
					3,
					4,
					6
				],
				effectType: "TimeOnSite",
				effectUnit: "flat"
			},
			{
				id: "gamers-wanted",
				category: "Architecture",
				tierNames: [
					void 0,
					void 0,
					"Gamers Wanted",
					"They're Out There",
					"Defy Boundaries",
					"Rise"
				],
				effects: [
					void 0,
					void 0,
					1,
					2,
					3,
					4
				],
				effectType: "TimeOnSite",
				effectUnit: "flat"
			},
			{
				id: "omniversal-override",
				category: "Language",
				tierNames: [
					void 0,
					void 0,
					"Omniversal Override",
					"Planetary Tranverser",
					"Dimensional Articulator",
					"Multi-Planar Transmuter"
				],
				effects: [
					void 0,
					void 0,
					-.02,
					-.03,
					-.04,
					-.05
				],
				effectType: "MarketDiscountPct",
				effectUnit: "pct"
			},
			{
				id: "the-black-rose",
				category: "Clothing",
				tierNames: [
					"The Black Rose",
					void 0,
					void 0,
					void 0,
					void 0,
					void 0
				],
				effects: [
					"Dark Gray",
					void 0,
					void 0,
					void 0,
					void 0,
					void 0
				],
				effectType: "UsernameColor",
				effectUnit: "cosmetic"
			},
			{
				id: "the-fractured-lilly",
				category: "Precious Gems",
				tierNames: [
					"The Fractured Lilly",
					void 0,
					void 0,
					void 0,
					void 0,
					void 0
				],
				effects: [
					0,
					void 0,
					void 0,
					void 0,
					void 0,
					void 0
				],
				effectType: "None",
				effectUnit: "flat"
			},
			{
				id: "the-veiled-thorn",
				category: "Weapon",
				tierNames: [
					"The Veiled Thorn",
					void 0,
					void 0,
					void 0,
					void 0,
					void 0
				],
				effects: [
					0,
					void 0,
					void 0,
					void 0,
					void 0,
					void 0
				],
				effectType: "None",
				effectUnit: "flat"
			},
			{
				id: "audio-archive-stone",
				category: "Clothing",
				tierNames: [
					void 0,
					void 0,
					void 0,
					void 0,
					void 0,
					"Audio Archive Stone"
				],
				effects: [
					void 0,
					void 0,
					void 0,
					void 0,
					void 0,
					"Tomato"
				],
				effectType: "UsernameColor",
				effectUnit: "cosmetic"
			}
		];
		TIER_NAME_ALIASES = {
			"Pn295 Recycler": {
				id: "pn295-unstable-battery",
				tier: 5
			},
			"H'erkow Warrior Script": {
				id: "herkow-warrior-script",
				tier: 0
			}
		};
		ARTIFACT_SETS = [
			{
				id: "first-contact",
				name: "First Contact",
				memberIds: [
					"sylphin-fission-blade",
					"pn295",
					"light-warping"
				],
				effects: [{
					type: "DailyCalendar",
					value: 1,
					unit: "flat"
				}, {
					type: "UsernameColor",
					value: 1,
					unit: "cosmetic"
				}]
			},
			{
				id: "stanley-excavation",
				name: "The Stanley Excavation",
				memberIds: [
					"chai-stones",
					"herkow-fertility-robes",
					"pn295-unstable-battery"
				],
				effects: [{
					type: "SteamQuests",
					value: 5,
					unit: "flat"
				}, {
					type: "MarketDiscountPct",
					value: -.15,
					unit: "pct"
				}]
			},
			{
				id: "zorathian-renaissance",
				name: "Zorathian Renaissance",
				memberIds: [
					"zorathian-cosmotheque",
					"flux",
					"bali-arches"
				],
				effects: [{
					type: "AllArpPct",
					value: .1,
					unit: "pct"
				}, {
					type: "UsernameColor",
					value: 1,
					unit: "cosmetic"
				}]
			},
			{
				id: "braxtine-garden",
				name: "Braxtine Garden",
				memberIds: [
					"the-black-rose",
					"the-crimsom-t",
					"the-nebula-c"
				],
				effects: [{
					type: "AllArpPct",
					value: 5,
					unit: "pct"
				}, {
					type: "TimeOnSite",
					value: 100,
					unit: "flat"
				}]
			}
		];
		BASE_ACTIVITY = {
			days: 1,
			timeOnSiteBasePerDay: 5,
			watchTwitchBasePerDay: 15,
			steamQuestBases: [
				15,
				25,
				25
			],
			discordPollBase: 5,
			discordPollsWhenPending: 2,
			discordPollPostHourUtc: 16,
			dailyQuestBase: 7,
			weekendQuestBase: 5,
			dailyCalendarBasePerDay: 5,
			steamCommunityEventReward: 20
		};
		MONTHLY_CATEGORY_USES = {
			["WatchTwitch"]: 30,
			["DailyCalendar"]: 30,
			["TimeOnSite"]: 30,
			["SteamQuests"]: 12,
			["DiscordPoll"]: 20
		};
		MONTHLY_ARP_FOR_PCT = 1800;
		END_GAME_HPC_UPGRADE_ORDER = [
			"herkow-plasma-chamber",
			"pn295",
			"chai-stones",
			"pn295-unstable-battery",
			"bali-arches",
			"sylphin-fission-blade",
			"zorathian-cosmotheque",
			"scion-of-the-light"
		];
		END_GAME_NO_HPC_UPGRADE_ORDER = [
			"pn295",
			"chai-stones",
			"pn295-unstable-battery",
			"bali-arches",
			"sylphin-fission-blade",
			"zorathian-cosmotheque",
			"scion-of-the-light"
		];
		NEW_GAME_UPGRADE_ORDER = [
			"bali-arches",
			"zorathian-cosmotheque",
			"flux",
			"scion-of-the-light"
		];
		END_GAME_HPC_STANDING = [
			"herkow-plasma-chamber",
			"chai-stones",
			"pn295"
		];
		END_GAME_NO_HPC_STANDING = [
			"pn295",
			"chai-stones",
			"bali-arches"
		];
		NEW_GAME_STANDING = [
			"bali-arches",
			"zorathian-cosmotheque",
			"flux"
		];
		MS_PER_DAY$1 = 864e5;
		MS_PER_MINUTE = 6e4;
		MS_PER_HOUR = 36e5;
		MS_PER_DAY = 864e5;
		TWITCH_MS_PER_ARP = MS_PER_MINUTE;
		STEAM_FREE_CACHE_KEY = "steamAppFreeCache";
		STEAM_FREE_TTL_PERMANENT_MS = 6048e5;
		STEAM_FREE_TTL_PRICE_MS = 864e5;
		STEAM_FREE_TTL_ERROR_MS = 36e5;
		STEAM_LIBRARY_PENDING_HINT = `Free on Steam — add it and play ~${String(10)} min so it shows as owned`;
		inflightLookup$1 = {};
		ARP_LOG_ROW_SELECTOR = ".card-table-row";
		ARP_LOG_AFTER_ROWS_SELECTOR = "#arp-logs-per-page, #arp-log-chart";
		ARP_LOG_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
		ARP_LOG_AMOUNT_RE = /^[+]?\d[\d,]*$/;
		ARP_LOG_TOGGLE_RE = /^[▼▲^▾▴]$/;
		ARP_LOG_UNSEEN_SCRAPED_AT = new Date(0).toISOString();
		BATTLE_PASS_SEASON_RE = /\/battle-pass\/(\d+)/;
		BATTLE_PASS_SEASON_LOOKAHEAD = 6;
		BATTLE_PASS_PATH_CACHE_MS = 9e5;
		battlePassPathCache = { at: 0 };
		BATTLE_PASS_ENDS_RE = /battle\s*pass\s*ends?\s*in\s*(\d{1,3}(?:\s*:\s*\d{1,2}){2,3})/i;
		LIVE_SCRAPE_CLAIM_RESURRECT_MS = 5e3;
		CLAIM_QUEUE_GAP_MS = 1500;
		claimEndpointCache = {};
		battlePassLiveWait = { claimButtonsSettled: false };
		BP_VISIT_AT_KEY = "ao-bp-visit-at";
		BP_LIVE_SCRAPE_KEY = "ao-bp-live-scrape";
		STEAM_QUEST_ELIGIBILITY_RECHECK_MS = 6 * MS_PER_HOUR;
		STEAM_QUEST_STATUS_ID_PREFIX = "control-center__steam-quest-status-";
		STEAM_LIBRARY_SYNC_LABEL = /^(Check Game|Visit Steam|Sync Games)$/i;
		STEAM_OWNERSHIP_DENIAL = /do not own|don['’]t own|not in your steam library|not in your library|must own this game/i;
		COMMUNITY_SAMPLE_MAX = 96;
		COMMUNITY_SAMPLE_VISIT_MIN_GAP_MS = 9e5;
		COMMUNITY_HOURS_REMOTE_SAMPLE_MIN_MS = 36e5;
		COMMUNITY_RATE_MIN_SPAN_MS = 9e5;
		COMMUNITY_RATE_WINDOW_MS = 864e5;
		COMMUNITY_TREND_WINDOW_MS = 1728e5;
		COMMUNITY_TREND_HALF_MIN_MS = 648e5;
		COMMUNITY_RATIO_MIN = .5;
		COMMUNITY_RATIO_MAX = 2;
		COMMUNITY_DECAY_TRUST = .5;
		COMMUNITY_RATIO_FLAT_EPS = .03;
		COMMUNITY_MAX_HOURS_PER_DAY = 8e4;
		CHECK_ICON_SELECTOR = ".fa-check, .fa-check-circle, .fa-square-check, .bi-check, .bi-check-lg";
		LOCK_ICON_SELECTOR = ".fa-lock, .fa-lock-alt, .fa-padlock, .bi-lock, .bi-lock-fill, .bi-padlock";
		DAILY_QUEST_STATUS_SELECTORS = [
			"[id^=\"control-center__daily-quest-status-\"]",
			"[id^=\"control-center__daily-quests-status-\"]",
			"[id^=\"control-center__weekend-quest-status-\"]",
			"[id^=\"control-center__quest-status-\"]"
		];
		HEADER_NAME = /^(incomplete|complete|status|game|quest|quests|reward|arp)$/i;
		CONTROL_CENTER_WIDGET = "[id^=\"control-center__\"], a.community-event-banner";
		MONTHLY_VAULT_CLAIM_USED_RE = /already claimed a game this month/i;
		VAULT_CLAIMED_BADGE_RE = /\bclaimed\b/i;
		VAULT_CLAIM_ACTION_RE = /\bclaim\b/i;
		VAULT_CARD_SELECTORS = [
			".gamevault-marketplace-product[data-product-price]",
			".marketplace-game-product[data-product-price]",
			".pointer.marketplace-game-small",
			".pointer.marketplace-game-large"
		].join(", ");
		FRAGMENT_CARD_SELECTORS = ".product-card.marketplace-product";
		CLAIMED_RE = /\bclaimed\b/i;
		OUT_OF_STOCK_RE = /out of stock/i;
		SITE_STATE_KEY = "artifactSiteState";
		DEFAULT_CAPS = {
			timeOnSite: "unknown",
			steamQuests: "unknown",
			watchTwitch: "unknown",
			dailyCalendar: "unknown",
			discordPoll: "unknown",
			dailyQuests: "unknown",
			steamCommunityEvent: "unknown"
		};
		UTC_DAILY_END_BUFFER_MS = 1 * MS_PER_HOUR;
		MODAL_ID = "alienware-artifact-optimizer";
		INLINE_ID = "alienware-artifact-optimizer-inline";
		CC_PANEL_ID = "alienware-artifact-optimizer-cc";
		ACH_PANEL_ID = "alienware-artifact-optimizer-ach";
		BP_CLAIM_BAR_ID = "alienware-artifact-optimizer-bp-claim";
		STYLE_ID$1 = "alienware-artifact-optimizer-styles";
		BACKDROP_ID = "alienware-artifact-optimizer-backdrop";
		DIALOG_ID = "alienware-artifact-optimizer-dialog";
		TWITCH_SETTINGS_ID = "alienware-artifact-optimizer-twitch-settings";
		TOAST_ID = "alienware-artifact-optimizer-toast";
		WORKING_TOAST_ID = "alienware-artifact-optimizer-working-toast";
		ARTIFACT_TIP_ID = "ao-artifact-tip-float";
		TOAST_MS = 2200;
		MODAL_LAYOUT = [
			["position", "fixed"],
			["top", "50%"],
			["left", "50%"],
			["transform", "translate(-50%, -50%)"],
			["z-index", "10001"],
			["width", "min(560px, 94vw)"],
			["max-height", "90vh"],
			["overflow-y", "auto"]
		];
		BACKDROP_LAYOUT = [
			["position", "fixed"],
			["inset", "0"],
			["background", "rgba(0, 0, 0, 0.85)"],
			["z-index", "10000"]
		];
		dialogState = {};
		ACCOUNT_ACTIONS_OFF_MESSAGE = "Account actions are off. Enable them in the full panel.";
		ACHIEVEMENT_AUTOMATION_KEYS = [
			"visitPages",
			"profileCosmetics",
			"watchVideos",
			"readArticles",
			"gameVault",
			"relayPosts",
			"relayReactions"
		];
		ACHIEVEMENT_AUTOMATION_COPY = {
			visitPages: {
				title: "Visit FAQ & Hive",
				hint: "On page load or Refresh: load FAQ and Hive when those visits are still unearned."
			},
			profileCosmetics: {
				title: "Profile & border changes",
				hint: "On page load or Refresh (once per UTC day): save About Me if needed, rotate border and avatar via the avatar save API."
			},
			readArticles: {
				title: "Read news articles",
				hint: "On page load or Refresh: open Pulse/news posts in batches until Read 1000 Articles is earned. Turning off stops a run in progress."
			},
			watchVideos: {
				title: "Watch videos",
				hint: "On page load or Refresh: open Arena video pages in batches until Watch 1000 Videos is earned. Turning off stops a run in progress."
			},
			gameVault: {
				title: "Enter Game Vault",
				hint: "On page load or Refresh: load the Game Vault page when Enter Game-Vault is still unearned."
			},
			relayPosts: {
				title: "Post & delete Relays",
				hint: "On page load or Refresh: create then delete Relay posts (~65s between creates) until the highest post-count achievement is earned. Turning off stops a run in progress."
			},
			relayReactions: {
				title: "React to Relays",
				hint: "On page load or Refresh: thumbs-up posts until React to 100 Relays is earned. Turning off stops a run in progress."
			}
		};
		FAQ_PATH = "/faq-contact";
		HIVE_PATH = "/page/hive-influencers";
		NEWS_PATH = "/ucf/News";
		VIDEOS_PATH = "/ucf/Video";
		RELAY_PATH = "/relay/my-feed";
		GAME_VAULT_PATH$1 = "/marketplace/game-vault";
		PROFILE_PATH = "/account/personalization";
		ACHIEVEMENTS = [
			define("Verified Member", "verified", {
				hint: "Finish email / account verification if AWA still asks for it.",
				kind: "inform"
			}),
			define("Add about me", "profile", {
				hint: "Add a short About Me on your profile.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				aliases: ["Add about me"],
				automation: "profileCosmetics"
			}),
			define("Add a background (Header Image)", "profile", {
				hint: "Upload a header/background image on your profile.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile"
			}),
			define("Add your first border", "avatar", {
				group: "border-first",
				rank: 1,
				hint: "Equip any profile border once.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Try it on", "avatar", {
				group: "border-use",
				rank: 1,
				hint: "Change your profile border once.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Use 5 different borders", "avatar", {
				group: "border-use",
				rank: 2,
				hint: "Equip 5 different borders over time.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Use 10 different borders", "avatar", {
				group: "border-use",
				rank: 3,
				hint: "Keep rotating borders you have not used yet.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Use 25 different borders", "avatar", {
				group: "border-use",
				rank: 4,
				hint: "Calendar and marketplace borders count toward this.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Change your border once a day for a week", "avatar", {
				group: "border-daily",
				rank: 1,
				hint: "Change your border each UTC day for 7 days.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Change your border once a month for a year", "avatar", {
				group: "border-monthly",
				rank: 1,
				hint: "Change your border at least once each calendar month for 12 months.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Change your avatar items every day for a week", "avatar", {
				group: "avatar-daily",
				rank: 1,
				hint: "Change an avatar item each day for 7 days.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Change your avatar once a month for 3 months", "avatar", {
				group: "avatar-monthly",
				rank: 1,
				hint: "Change your avatar at least once a month for 3 months.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Change your avatar once a month for 6 months", "avatar", {
				group: "avatar-monthly",
				rank: 2,
				hint: "Keep a monthly avatar change going for 6 months.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Change your avatar once a month for 1 year", "avatar", {
				group: "avatar-monthly",
				rank: 3,
				hint: "Keep a monthly avatar change going for 12 months.",
				href: PROFILE_PATH,
				hrefLabel: "Open profile",
				automation: "profileCosmetics"
			}),
			define("Visit the FAQ page", "visitPages", {
				hint: "Open the FAQ / support page once.",
				href: FAQ_PATH,
				hrefLabel: "Visit FAQ",
				automation: "visitPages"
			}),
			define("Visit the Hive page", "visitPages", {
				hint: "Open the Hive influencers page once (Community → Hive).",
				href: HIVE_PATH,
				hrefLabel: "Visit Hive",
				automation: "visitPages"
			}),
			define("Spend 1 hour on AWA", "timeOnSite", {
				hint: "Stay signed in on Alienware Arena for a cumulative hour.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Connect Discord", "connections", {
				hint: "Link Discord in account settings / Arena Connect.",
				kind: "inform"
			}),
			define("Connect your Twitch account", "connections", {
				hint: "Link Twitch under account connections.",
				kind: "inform"
			}),
			define("Connect your Steam account", "connections", {
				hint: "Link Steam under account connections.",
				kind: "inform"
			}),
			define("Make your first purchase in the Marketplace", "marketplace", {
				hint: "Buy anything once in the ARP Marketplace (fragments, cosmetics, etc.).",
				kind: "inform"
			}),
			define("Watch 10 Videos", "watchVideos", {
				group: "watch-videos",
				rank: 1,
				hint: "Watch 10 videos on Alienware Arena.",
				href: VIDEOS_PATH,
				hrefLabel: "Open videos",
				automation: "watchVideos"
			}),
			define("Watch 100 Videos", "watchVideos", {
				group: "watch-videos",
				rank: 2,
				hint: "Keep watching Arena videos toward 100.",
				href: VIDEOS_PATH,
				hrefLabel: "Open videos",
				automation: "watchVideos"
			}),
			define("Watch 1000 Videos", "watchVideos", {
				group: "watch-videos",
				rank: 3,
				hint: "Keep watching Arena videos toward 1000.",
				href: VIDEOS_PATH,
				hrefLabel: "Open videos",
				automation: "watchVideos"
			}),
			define("Read 10 News Articles", "readArticles", {
				group: "read-articles",
				rank: 1,
				hint: "Open 10 Pulse / news articles.",
				href: NEWS_PATH,
				hrefLabel: "Open news",
				automation: "readArticles"
			}),
			define("Read 100 News Articles", "readArticles", {
				group: "read-articles",
				rank: 2,
				hint: "Keep reading Arena news toward 100.",
				href: NEWS_PATH,
				hrefLabel: "Open news",
				automation: "readArticles"
			}),
			define("Read 1000 News Articles", "readArticles", {
				group: "read-articles",
				rank: 3,
				hint: "Keep reading Arena news toward 1000.",
				href: NEWS_PATH,
				hrefLabel: "Open news",
				automation: "readArticles"
			}),
			define("Enter Game-Vault", "gameVault", {
				group: "vault-enter",
				rank: 1,
				hint: "Open the Game Vault page once.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				automation: "gameVault"
			}),
			define("Enter Game-Vault 5 times", "gameVault", {
				group: "vault-enter",
				rank: 2,
				hint: "Visit Game Vault on 5 different days / entries.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				automation: "gameVault"
			}),
			define("Enter Game-Vault 12 times", "gameVault", {
				group: "vault-enter",
				rank: 3,
				hint: "Keep entering Game Vault toward 12 visits.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				automation: "gameVault"
			}),
			define("Enter Game-Vault 24 times", "gameVault", {
				group: "vault-enter",
				rank: 4,
				hint: "Keep entering Game Vault toward 24 visits.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				automation: "gameVault"
			}),
			define("Get 1 game from game vault", "gameVault", {
				group: "vault-claim",
				rank: 1,
				hint: "Claim one Game Vault title when you have enough ARP.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				kind: "inform"
			}),
			define("Get 5 games from game vault", "gameVault", {
				group: "vault-claim",
				rank: 2,
				hint: "Claim 5 Game Vault titles over time.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				kind: "inform"
			}),
			define("Get 10 games from game vault", "gameVault", {
				group: "vault-claim",
				rank: 3,
				hint: "Claim 10 Game Vault titles over time.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				kind: "inform"
			}),
			define("Post a relay", "relay", {
				group: "relay-post",
				rank: 1,
				hint: "Post one Relay (community post).",
				href: RELAY_PATH,
				hrefLabel: "Open Relay",
				aliases: ["Post a Relay"],
				automation: "relayPosts"
			}),
			define("Post 10 Relays", "relay", {
				group: "relay-post",
				rank: 2,
				hint: "Post 10 Relays.",
				href: RELAY_PATH,
				hrefLabel: "Open Relay",
				automation: "relayPosts"
			}),
			define("Post 50 relays", "relay", {
				group: "relay-post",
				rank: 3,
				hint: "Post 50 Relays.",
				href: RELAY_PATH,
				hrefLabel: "Open Relay",
				automation: "relayPosts"
			}),
			define("Comment on a relay", "relay", {
				group: "relay-comment",
				rank: 1,
				hint: "Leave a comment on someone else's Relay.",
				href: RELAY_PATH,
				hrefLabel: "Open Relay"
			}),
			define("React to a relay", "relay", {
				group: "relay-react",
				rank: 1,
				hint: "React to one Relay.",
				href: RELAY_PATH,
				hrefLabel: "Open Relay",
				automation: "relayReactions"
			}),
			define("React to 10 relays", "relay", {
				group: "relay-react",
				rank: 2,
				hint: "React to 10 Relays.",
				href: RELAY_PATH,
				hrefLabel: "Open Relay",
				automation: "relayReactions"
			}),
			define("React to 50 relays", "relay", {
				group: "relay-react",
				rank: 3,
				hint: "React to 50 Relays.",
				href: RELAY_PATH,
				hrefLabel: "Open Relay",
				automation: "relayReactions"
			}),
			define("React to 100 relays", "relay", {
				group: "relay-react",
				rank: 4,
				hint: "React to 100 Relays.",
				href: RELAY_PATH,
				hrefLabel: "Open Relay",
				automation: "relayReactions"
			}),
			define("Vote on your first Arena Connect Poll", "discord", {
				group: "discord-poll",
				rank: 1,
				hint: "Vote on the current Discord / Arena Connect poll (also in What to do).",
				coveredByActionPlan: true
			}),
			define("Vote on 10 Arena Connect polls", "discord", {
				group: "discord-poll",
				rank: 2,
				hint: "Keep voting on weekday Discord polls.",
				coveredByActionPlan: true
			}),
			define("Vote on 50 Arena Connect polls", "discord", {
				group: "discord-poll",
				rank: 3,
				hint: "Long-run Discord poll votes.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Vote on 100 Arena Connect polls", "discord", {
				group: "discord-poll",
				rank: 4,
				hint: "Long-run Discord poll votes.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Vote on 500 Arena Connect polls", "discord", {
				group: "discord-poll",
				rank: 5,
				hint: "Long-run Discord poll votes.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Play all 3 Steam quests", "steamQuests", {
				group: "steam-all-three",
				rank: 1,
				hint: "Finish all three weekly Steam quests (also in What to do).",
				coveredByActionPlan: true
			}),
			define("Play all 3 Steam quests 5 times", "steamQuests", {
				group: "steam-all-three",
				rank: 2,
				hint: "Clear all three Steam quests for 5 weeks.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Play all 3 Steam quests 10 times", "steamQuests", {
				group: "steam-all-three",
				rank: 3,
				hint: "Clear all three Steam quests for 10 weeks.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Play all 3 Steam quests 20 times", "steamQuests", {
				group: "steam-all-three",
				rank: 4,
				hint: "Clear all three Steam quests for 20 weeks.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Play all 3 Steam quests 50 times", "steamQuests", {
				group: "steam-all-three",
				rank: 5,
				hint: "Clear all three Steam quests for 50 weeks.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Steam: Play 10 Steam Quests", "steamQuests", {
				group: "steam-quest-count",
				rank: 1,
				hint: "Complete 10 Steam quests over time.",
				coveredByActionPlan: true
			}),
			define("Steam: Play 25 Steam Quests", "steamQuests", {
				group: "steam-quest-count",
				rank: 2,
				hint: "Complete 25 Steam quests over time.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Steam: Play 50 Steam Quests", "steamQuests", {
				group: "steam-quest-count",
				rank: 3,
				hint: "Complete 50 Steam quests over time.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Steam: Play 100 Steam Quests", "steamQuests", {
				group: "steam-quest-count",
				rank: 4,
				hint: "Complete 100 Steam quests over time.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Steam: Play 365 Steam Quests", "steamQuests", {
				group: "steam-quest-count",
				rank: 5,
				hint: "Complete 365 Steam quests over time.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Steam: Play 10 hours", "steamHours", {
				group: "steam-hours",
				rank: 1,
				hint: "Play tracked Steam hours through Arena quests.",
				coveredByActionPlan: true
			}),
			define("Steam: Play 50 hours", "steamHours", {
				group: "steam-hours",
				rank: 2,
				hint: "Keep playing Steam quests toward 50 hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Steam: Play 125 hours", "steamHours", {
				group: "steam-hours",
				rank: 3,
				hint: "Keep playing Steam quests toward 125 hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Steam: Play 500 hours", "steamHours", {
				group: "steam-hours",
				rank: 4,
				hint: "Long-run Steam hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Steam: Play 1000 hours", "steamHours", {
				group: "steam-hours",
				rank: 5,
				hint: "Long-run Steam hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Steam: Play 2500 hours", "steamHours", {
				group: "steam-hours",
				rank: 6,
				hint: "Long-run Steam hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Steam: Play 10000 hours", "steamHours", {
				group: "steam-hours",
				rank: 7,
				hint: "Long-run Steam hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Watch 10 hours of Twitch on Nexus channels", "twitchNexus", {
				group: "twitch-nexus",
				rank: 1,
				hint: "Watch Twitch via Arena on Nexus channels (also in What to do).",
				coveredByActionPlan: true
			}),
			define("Watch 100 hours of Twitch on Nexus channels", "twitchNexus", {
				group: "twitch-nexus",
				rank: 2,
				hint: "Long-run Nexus Twitch hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Watch 1000 Hours of Twitch.tv on Nexus channels", "twitchNexus", {
				group: "twitch-nexus",
				rank: 3,
				hint: "Long-run Nexus Twitch hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Watch 10 hours of Twitch.tv on Hive channels", "twitchHive", {
				group: "twitch-hive",
				rank: 1,
				hint: "Watch Twitch via Arena on Hive channels.",
				coveredByActionPlan: true
			}),
			define("Watch 100 Hours of Twitch.tv on Hive channels", "twitchHive", {
				group: "twitch-hive",
				rank: 2,
				hint: "Long-run Hive Twitch hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Watch 1000 Hours of Twitch.tv on Hive channels", "twitchHive", {
				group: "twitch-hive",
				rank: 3,
				hint: "Long-run Hive Twitch hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Get your first border from Calendar rewards", "calendarBorders", {
				group: "calendar-borders",
				rank: 1,
				hint: "Claim Daily Calendar until a border drops (also in What to do).",
				coveredByActionPlan: true
			}),
			define("Get all the borders from a monthly calendar", "calendarBorders", {
				group: "calendar-borders",
				rank: 2,
				hint: "Do not miss Daily Calendar days this month.",
				coveredByActionPlan: true
			}),
			define("Get all borders from calendar for 3 months", "calendarBorders", {
				group: "calendar-borders",
				rank: 3,
				hint: "Perfect calendar months stack.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Get all borders from calendar for 6 months", "calendarBorders", {
				group: "calendar-borders",
				rank: 4,
				hint: "Perfect calendar months stack.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Get all borders from calendar for 1 year", "calendarBorders", {
				group: "calendar-borders",
				rank: 5,
				hint: "Perfect calendar months stack.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Receive all 28-day rewards in a single month", "streaks", {
				group: "streaks-28",
				rank: 1,
				hint: "Claim every Daily Calendar day in the 28-day track.",
				coveredByActionPlan: true
			}),
			define("Receive all 28-day rewards for 3 months", "streaks", {
				group: "streaks-28",
				rank: 2,
				hint: "Keep a perfect 28-day calendar streak for 3 months.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Receive all 28-day rewards for 6 months", "streaks", {
				group: "streaks-28",
				rank: 3,
				hint: "Keep a perfect 28-day calendar streak for 6 months.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Receive all 28-day rewards for 1 year", "streaks", {
				group: "streaks-28",
				rank: 4,
				hint: "Keep a perfect 28-day calendar streak for 12 months.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Be a member for 1 year", "years", {
				group: "years",
				rank: 1,
				hint: "Passive — wait for the anniversary.",
				kind: "inform"
			}),
			define("Be a member for 2 years", "years", {
				group: "years",
				rank: 2,
				hint: "Passive — wait for the anniversary.",
				kind: "inform"
			}),
			define("Be a member for 3 years", "years", {
				group: "years",
				rank: 3,
				hint: "Passive — wait for the anniversary.",
				kind: "inform"
			}),
			define("Be a member for 4 years", "years", {
				group: "years",
				rank: 4,
				hint: "Passive — wait for the anniversary.",
				kind: "inform"
			}),
			define("Be a member for 5 years", "years", {
				group: "years",
				rank: 5,
				hint: "Passive — wait for the anniversary.",
				kind: "inform"
			}),
			define("Be a member for 6 years", "years", {
				group: "years",
				rank: 6,
				hint: "Passive — wait for the anniversary.",
				kind: "inform"
			}),
			define("Be a member for 7 years", "years", {
				group: "years",
				rank: 7,
				hint: "Passive — wait for the anniversary.",
				kind: "inform"
			}),
			define("Be a member for 8 years", "years", {
				group: "years",
				rank: 8,
				hint: "Passive — wait for the anniversary.",
				kind: "inform"
			}),
			define("Be a member for 9 years", "years", {
				group: "years",
				rank: 9,
				hint: "Passive — wait for the anniversary.",
				kind: "inform"
			}),
			define("Be a member for 10 years", "years", {
				group: "years",
				rank: 10,
				hint: "Passive — wait for the anniversary.",
				kind: "inform"
			}),
			define("Reach Tier 2", "tiers", {
				group: "tiers",
				rank: 1,
				hint: "Earn lifetime ARP to raise your Arena tier.",
				kind: "inform"
			}),
			define("Reach Tier 3", "tiers", {
				group: "tiers",
				rank: 2,
				hint: "Earn lifetime ARP to raise your Arena tier.",
				kind: "inform"
			}),
			define("Reach Tier 4", "tiers", {
				group: "tiers",
				rank: 3,
				hint: "Earn lifetime ARP to raise your Arena tier.",
				kind: "inform"
			}),
			define("Reach Tier 5", "tiers", {
				group: "tiers",
				rank: 4,
				hint: "Earn lifetime ARP to raise your Arena tier.",
				kind: "inform"
			}),
			define("Enter A Comm Event", "communityEvents", {
				group: "community-events-onboard",
				rank: 1,
				hint: "Join any live Community Event once (onboarding).",
				coveredByActionPlan: true,
				aliases: ["Enter a Comm Event", "Enter a Community Event"]
			}),
			define("Participate in a Community Event", "communityEvents", {
				group: "community-events",
				rank: 1,
				hint: "Play required hours in a live Community Event (also in What to do).",
				coveredByActionPlan: true
			}),
			define("Participate in 2 Community Events", "communityEvents", {
				group: "community-events",
				rank: 2,
				hint: "Join the next live Community Event.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Participate in 5 Community Events", "communityEvents", {
				group: "community-events",
				rank: 3,
				hint: "Join live Community Events as they appear.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Participate in 10 Community Events", "communityEvents", {
				group: "community-events",
				rank: 4,
				hint: "Join live Community Events as they appear.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Participate in 20 Community Events", "communityEvents", {
				group: "community-events",
				rank: 5,
				hint: "Join live Community Events as they appear.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Finish all required personal hours for a community event", "communityHours", {
				group: "community-hours",
				rank: 1,
				hint: "Finish the personal-hours track on a live event.",
				coveredByActionPlan: true
			}),
			define("Finish 20 personal hours for community events", "communityHours", {
				group: "community-hours",
				rank: 2,
				hint: "Keep playing Community Event hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Finish 50 personal hours for community events", "communityHours", {
				group: "community-hours",
				rank: 3,
				hint: "Keep playing Community Event hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Finish 100 personal hours for community events", "communityHours", {
				group: "community-hours",
				rank: 4,
				hint: "Keep playing Community Event hours.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Equip an artifact", "artifacts", {
				group: "artifact-equip",
				rank: 1,
				hint: "Equip any artifact in the Showroom (also in What to do).",
				coveredByActionPlan: true
			}),
			define("Equip 5 artifacts", "artifacts", {
				group: "artifact-equip",
				rank: 2,
				hint: "Equip 5 different artifacts over time.",
				coveredByActionPlan: true
			}),
			define("Equip 15 artifacts", "artifacts", {
				group: "artifact-equip",
				rank: 3,
				hint: "Equip 15 different artifacts over time.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Upgrade an artifact", "artifacts", {
				group: "artifact-upgrade",
				rank: 1,
				hint: "Spend fragments to upgrade any artifact.",
				coveredByActionPlan: true
			}),
			define("Upgrade 3 artifacts", "artifacts", {
				group: "artifact-upgrade",
				rank: 2,
				hint: "Upgrade 3 different artifacts.",
				coveredByActionPlan: true
			}),
			define("Upgrade 7 Artifacts", "artifacts", {
				group: "artifact-upgrade",
				rank: 3,
				hint: "Upgrade 7 different artifacts.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Fully Upgrade an artifact", "artifacts", {
				group: "artifact-max",
				rank: 1,
				hint: "Take one artifact to max tier.",
				coveredByActionPlan: true
			}),
			define("Fully Upgrade 3 artifacts", "artifacts", {
				group: "artifact-max",
				rank: 2,
				hint: "Max 3 artifacts.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Fully Upgrade 5 artifacts", "artifacts", {
				group: "artifact-max",
				rank: 3,
				hint: "Max 5 artifacts.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Spend 100 ARP", "spendArp", {
				group: "spend-arp",
				rank: 1,
				hint: "Spend ARP in Game Vault or the marketplace.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				kind: "inform"
			}),
			define("Spend 1000 ARP", "spendArp", {
				group: "spend-arp",
				rank: 2,
				hint: "Keep claiming vault / marketplace spends.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				kind: "inform"
			}),
			define("Spend 5000 ARP", "spendArp", {
				group: "spend-arp",
				rank: 3,
				hint: "Keep claiming vault / marketplace spends.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				kind: "inform"
			}),
			define("Spend 10000 ARP", "spendArp", {
				group: "spend-arp",
				rank: 4,
				hint: "Keep claiming vault / marketplace spends.",
				href: GAME_VAULT_PATH$1,
				hrefLabel: "Open vault",
				kind: "inform"
			}),
			define("Earn 5 fragments", "fragments", {
				group: "fragments",
				rank: 1,
				hint: "Fragments drop from daily play and Battle Pass — already covered by daily ARP work.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Earn 15 fragments", "fragments", {
				group: "fragments",
				rank: 2,
				hint: "Keep doing daily ARP sources.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Earn 30 fragments", "fragments", {
				group: "fragments",
				rank: 3,
				hint: "Keep doing daily ARP sources.",
				coveredByActionPlan: true,
				kind: "inform"
			}),
			define("Earn 50 fragments", "fragments", {
				group: "fragments",
				rank: 4,
				hint: "Keep doing daily ARP sources.",
				coveredByActionPlan: true,
				kind: "inform"
			})
		];
		new Map(ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]));
		ACHIEVEMENT_BY_TITLE = new Map();
		for (const achievement of ACHIEVEMENTS) {
			ACHIEVEMENT_BY_TITLE.set(normalizeAchievementTitle(achievement.title), achievement);
			const aliases = achievement.aliases ?? [];
			for (const alias of aliases) ACHIEVEMENT_BY_TITLE.set(normalizeAchievementTitle(alias), achievement);
		}
		RELAY_CREATE_PATH = "/relay/posts/create";
		RELAY_POST_CONTENT = "Relay post";
		RELAY_STEP_DELAY_MS = 7e3;
		RELAY_CREATE_COOLDOWN_MS = 65e3;
		RelayCreateRateLimitedError = class extends Error {
			constructor(message = "relay create rate-limited (response was my-feed, no post id)") {
				super(message);
				this.name = "RelayCreateRateLimitedError";
			}
		};
		RELAY_POST_UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
		RELAY_POST_THRESHOLDS = [
			{
				id: "post-a-relay",
				title: "Post a relay",
				count: 1
			},
			{
				id: "post-10-relays",
				title: "Post 10 Relays",
				count: 10
			},
			{
				id: "post-50-relays",
				title: "Post 50 relays",
				count: 50
			}
		];
		VISIT_BATCH_BUDGET_MS = 45e3;
		VISIT_PATH_HISTORY_CAP = 1200;
		RELAY_REACT_CREATE_PATH = "/relay/reactions/create";
		RELAY_REACT_EMOJI = "thumbs up";
		RELAY_REACT_TAG = "7";
		RELAY_REACT_DELAY_MS = 1750;
		RELAY_REACT_RATE_LIMIT_BACKOFF_MS = 15e3;
		RELAY_REACT_THRESHOLDS = [
			{
				id: "react-to-a-relay",
				title: "React to a relay",
				count: 1
			},
			{
				id: "react-to-10-relays",
				title: "React to 10 relays",
				count: 10
			},
			{
				id: "react-to-50-relays",
				title: "React to 50 relays",
				count: 50
			},
			{
				id: "react-to-100-relays",
				title: "React to 100 relays",
				count: 100
			}
		];
		SETTINGS_KEY = "achievementSettings";
		COOLDOWNS_KEY = "achievementCooldowns";
		DEFAULT_AUTOMATIONS = {
			visitPages: false,
			profileCosmetics: false,
			watchVideos: false,
			readArticles: false,
			gameVault: false,
			relayPosts: false,
			relayReactions: false
		};
		defaultAchievementSettings = {
			runAutomatically: false,
			automations: { ...DEFAULT_AUTOMATIONS }
		};
		SNAPSHOT_KEY$1 = "achievementSnapshot";
		FORCE_REFRESH_COOLDOWN_MS$1 = 5e3;
		IFRAME_TIMEOUT_MS = 8e3;
		IFRAME_SETTLE_MS$1 = 400;
		PERSONALIZATION_PATH = "/account/personalization";
		AUTOMATION_VISIT_TIMEOUT_MS = 5e3;
		AUTOMATION_BATCH_BUDGET_MS = 2e4;
		NOT_EARNED_PATTERN = /not earned yet/i;
		COUNT_MARKER = " achievements";
		CARD_SELECTOR = [
			".achievement-card",
			".achievement",
			".achievements-item",
			".member-achievement",
			".achievement-item"
		].join(", ");
		MIN_FRESH_ITEM_COUNT = 15;
		profileCosmeticsLock = { isRunning: false };
		relayPostsLock = { isRunning: false };
		RELAY_REACT_WORKING_KIND = "react";
		relayReactionsLock = { isRunning: false };
		deferredHeavyAutomationsLock = { isRunning: false };
		KIND_RANK = {
			action: 0,
			schedule: 1,
			info: 2
		};
		CHAIN_RANK = {
			before: 0,
			equip: 1,
			after: 2
		};
		lifetimeArpPolicy = {
			id: "lifetimeArp",
			comparators: [
				{
					id: "kind",
					compare(a, b) {
						return (KIND_RANK[a.kind] ?? 2) - (KIND_RANK[b.kind] ?? 2);
					}
				},
				{
					id: "readyAt",
					compare(a, b) {
						return a.timing.readyAtMs - b.timing.readyAtMs;
					}
				},
				{
					id: "chain",
					compare(a, b) {
						return (CHAIN_RANK[a.constraints.chain ?? "before"] ?? 0) - (CHAIN_RANK[b.constraints.chain ?? "before"] ?? 0);
					}
				},
				{
					id: "duration",
					compare(a, b) {
						return a.timing.durationMs - b.timing.durationMs;
					}
				},
				{
					id: "slack",
					compare(a, b) {
						return taskDeadlineMs(a) - a.timing.durationMs - (taskDeadlineMs(b) - b.timing.durationMs);
					}
				},
				{
					id: "arp",
					compare(a, b) {
						return (b.value.arp ?? 0) - (a.value.arp ?? 0);
					}
				}
			]
		};
		TIME_ON_SITE_DURATION_MS$2 = BASE_ACTIVITY.timeOnSiteBasePerDay * MS_PER_MINUTE;
		BP_CLAIM_BUFFER_MS = 6e5;
		deferBattlePassCache = new WeakMap();
		steamQuests = {
			key: "steamQuests",
			cadence: "weekly",
			completion: "instant",
			bonusBucket: "steamQuests",
			isDue(state) {
				return isActivityPending(state.caps, "steamQuests");
			},
			opportunities(input) {
				const freq = input.frequency ?? 1;
				const bases = steamBasesInWearWindow(input);
				if (bases.length === 0) return [];
				return bases.map((base) => ({
					baseArp: base * freq,
					categoryBonus: input.bonuses.steamQuests * freq,
					availableFromMs: 0,
					breakdownKey: "steamQuests"
				}));
			}
		};
		dailyQuests = {
			key: "dailyQuests",
			cadence: "utcDaily",
			completion: "instant",
			isDue(state) {
				return isActivityPending(state.caps, "dailyQuests");
			},
			opportunities(input) {
				const { state, waitMs, nowMs, horizonMs = COOLDOWN_MS } = input;
				const freq = input.frequency ?? 1;
				const dayStartsMs = completableUtcDayStarts(waitMs, 0, {
					todayAvailable: isActivityPending(state.caps, "dailyQuests"),
					horizonMs,
					now: nowMs
				});
				if (dayStartsMs.length === 0) return [];
				const opps = [];
				for (const startMs of dayStartsMs) {
					const onDay = new Date(nowMs + startMs);
					opps.push({
						baseArp: BASE_ACTIVITY.dailyQuestBase * freq,
						availableFromMs: startMs,
						breakdownKey: "dailyQuests"
					});
					if (onDay.getUTCDay() === 0 || onDay.getUTCDay() === 6) opps.push({
						baseArp: BASE_ACTIVITY.weekendQuestBase * freq,
						availableFromMs: startMs,
						breakdownKey: "weekendQuests"
					});
				}
				return opps;
			}
		};
		watchTwitch = {
			key: "watchTwitch",
			cadence: "utcDaily",
			completion: "timed",
			bonusBucket: "watchTwitch",
			isDue(state) {
				return isActivityAvailable(state.caps, "watchTwitch");
			},
			opportunities(input) {
				const { state, bonuses, waitMs, nowMs, horizonMs = COOLDOWN_MS } = input;
				const twitchFlat = bonuses.watchTwitch;
				const midnight = msUntilNextUtcMidnight(nowMs);
				const todayRemaining = twitchWatchRemainingMs(state, twitchFlat) / 6e4;
				const fullDay = (state.watchTwitch?.capArp ?? BASE_ACTIVITY.watchTwitchBasePerDay) + twitchFlat;
				const opps = [];
				if (todayRemaining > 0 && canCompleteInWearWindow(0, midnight, waitMs, todayRemaining * 6e4, horizonMs)) opps.push({
					baseArp: todayRemaining,
					availableFromMs: 0,
					durationMs: todayRemaining * TWITCH_MS_PER_ARP,
					breakdownKey: "watchTwitch"
				});
				const laterDays = completableUtcDayStarts(waitMs, fullDay * TWITCH_MS_PER_ARP, {
					todayAvailable: false,
					now: nowMs,
					horizonMs
				});
				for (const dayStart of laterDays) if (dayStart > 0) opps.push({
					baseArp: fullDay,
					availableFromMs: dayStart,
					durationMs: fullDay * TWITCH_MS_PER_ARP,
					breakdownKey: "watchTwitch"
				});
				return opps;
			}
		};
		TIME_ON_SITE_DURATION_MS$1 = BASE_ACTIVITY.timeOnSiteBasePerDay * MS_PER_MINUTE;
		ACTIVITIES = {
			steamQuests,
			dailyQuests,
			watchTwitch,
			timeOnSite: {
				key: "timeOnSite",
				cadence: "utcDaily",
				completion: "timed",
				bonusBucket: "timeOnSite",
				isDue(state) {
					return isActivityAvailable(state.caps, "timeOnSite");
				},
				opportunities(input) {
					const { state, bonuses, waitMs, nowMs, horizonMs = COOLDOWN_MS } = input;
					const freq = input.frequency ?? 1;
					const tosDays = completableUtcDayStarts(waitMs, TIME_ON_SITE_DURATION_MS$1, {
						todayAvailable: isActivityAvailable(state.caps, "timeOnSite"),
						horizonMs,
						now: nowMs
					});
					if (tosDays.length === 0) return [];
					return tosDays.map((dayStart) => ({
						baseArp: BASE_ACTIVITY.timeOnSiteBasePerDay * freq,
						categoryBonus: bonuses.timeOnSite * freq,
						availableFromMs: dayStart,
						durationMs: TIME_ON_SITE_DURATION_MS$1,
						breakdownKey: "timeOnSite"
					}));
				}
			},
			dailyCalendar: {
				key: "dailyCalendar",
				cadence: "utcDaily",
				completion: "autoClaim",
				bonusBucket: "dailyCalendar",
				isDue() {
					return true;
				},
				opportunities(input) {
					const { bonuses, waitMs, nowMs, horizonMs = COOLDOWN_MS } = input;
					const freq = input.frequency ?? 1;
					const calendarDays = completableUtcDayStarts(waitMs, 0, {
						todayAvailable: false,
						horizonMs,
						now: nowMs
					});
					if (calendarDays.length === 0) return [];
					return calendarDays.map((dayStart) => ({
						baseArp: BASE_ACTIVITY.dailyCalendarBasePerDay * freq,
						categoryBonus: bonuses.dailyCalendar * freq,
						availableFromMs: dayStart,
						breakdownKey: "dailyCalendar"
					}));
				}
			},
			discordPoll: {
				key: "discordPoll",
				cadence: "weekdayPoll",
				completion: "instant",
				bonusBucket: "discordPoll",
				isDue(state) {
					return isActivityPending(state.caps, "discordPoll");
				},
				opportunities(input) {
					const { state, bonuses } = input;
					if (!isActivityPending(state.caps, "discordPoll")) return [];
					const freq = input.frequency ?? 1;
					const polls = BASE_ACTIVITY.discordPollsWhenPending * freq;
					return [{
						baseArp: BASE_ACTIVITY.discordPollBase * polls,
						categoryBonus: bonuses.discordPoll * polls,
						availableFromMs: 0,
						breakdownKey: "discordPoll"
					}];
				}
			},
			steamCommunityEvent: {
				key: "steamCommunityEvent",
				cadence: "event",
				completion: "autoClaim",
				isDue(state) {
					const event = state.communityEvent;
					return Boolean(event?.isLive && canEarnCommunityEventArp(event));
				},
				opportunities(input) {
					const freq = input.frequency ?? 1;
					const arp = communityEventArp(input);
					if (arp <= 0) return [];
					return [{
						baseArp: arp * freq,
						availableFromMs: 0,
						breakdownKey: "steamCommunityEvent"
					}];
				}
			}
		};
		BOOST_THEN_FLATS_LUMP_KEYS = ["steamCommunityEvent", "battlePassClaims"];
		UPGRADE_PATH_MAX = 5;
		VAULT_PRIORITY_DISCOUNT_PCT = .1;
		lifetimeArpArtifactPolicy = {
			id: "lifetimeArp",
			comparators: [],
			loadoutObjective: (c) => c.weeklyArp
		};
		marketplaceDiscountArtifactPolicy = {
			id: "marketplaceDiscount",
			comparators: [],
			loadoutObjective: (c) => {
				if (c.marketDiscountPct >= .1) return Math.round(c.marketDiscountPct * 1e4) * 1e6 + c.weeklyArp;
				return c.weeklyArp;
			}
		};
		gameVaultDiscountArtifactPolicy = {
			id: "gameVaultDiscount",
			comparators: [],
			loadoutObjective: (c) => {
				if (c.marketDiscountPct >= .1) return Math.round(c.marketDiscountPct * 1e4) * 1e6 + c.weeklyArp;
				return c.weeklyArp;
			}
		};
		BREAKDOWN_LABELS$1 = {
			timeOnSite: "Time on Site",
			steamQuests: "Steam Quests",
			watchTwitch: "Watch Twitch",
			dailyCalendar: "Daily Calendar",
			discordPoll: "Discord Poll",
			dailyQuests: "Daily quests",
			weekendQuests: "Weekend quests",
			battlePassClaims: "Battle Pass claims",
			steamCommunityEvent: "Steam Community Event"
		};
		ACTIVITY_TODO_RULES = [
			{
				key: "steamQuests",
				isDue: (caps) => isActivityPending(caps, "steamQuests")
			},
			{
				key: "dailyQuests",
				isDue: (caps) => isActivityPending(caps, "dailyQuests")
			},
			{
				key: "watchTwitch",
				isDue: (caps) => isActivityAvailable(caps, "watchTwitch")
			},
			{
				key: "timeOnSite",
				isDue: (caps) => isActivityAvailable(caps, "timeOnSite")
			}
		];
		UTC_DAILY_KEYS = new Set([
			"watchTwitch",
			"dailyQuests",
			"timeOnSite"
		]);
		TIME_ON_SITE_DURATION_MS = BASE_ACTIVITY.timeOnSiteBasePerDay * MS_PER_MINUTE;
		STEAM_WEEK_MS = 7 * MS_PER_DAY;
		PLAN_PROVIDERS = [
			provideCautions,
			provideBattlePass,
			provideActivities,
			provideDiscordPoll,
			provideEquip
		];
		EMPTY_TODO = {
			tone: "muted",
			text: "Nothing urgent — check back after activities refresh",
			urgency: {
				kind: "info",
				readyAtMs: 0,
				durationMs: 0
			}
		};
		boundTipRoots = new WeakSet();
		DECIDED_BY_PHRASE = {
			kind: "Ordered ahead of later/scheduled work",
			readyAt: "Sooner unlock than the next step",
			chain: "Swap sequencing",
			duration: "Shorter step first",
			slack: "Tighter deadline",
			arp: "Higher ARP than the next step"
		};
		MAX_ACTION_TODOS = 8;
		MAX_INFORM_TODOS = 3;
		BORDER_GROUPS = new Set([
			"border-first",
			"border-use",
			"border-daily",
			"border-monthly"
		]);
		AVATAR_GROUPS = new Set(["avatar-daily", "avatar-monthly"]);
		ABOUT_ME_ID = "add-about-me";
		defaultSettings = {
			higherTier: "hide",
			autoSyncTier: true,
			outOfStock: "hide",
			claimed: "hide",
			closedGiveaways: "hide",
			enteredGiveaways: "hide"
		};
		FILTER_MODES = new Set([
			"off",
			"dim",
			"hide"
		]);
		BACKUP_VALUE_KEYS = [
			"artifactOptimizerSettings",
			"achievementSettings",
			"achievementCooldowns",
			"filterSettings",
			"ucfReadingMode",
			"ucfClassicTables"
		];
		UCF_READING_KEY = "ucfReadingMode";
		UCF_TABLES_KEY = "ucfClassicTables";
		ACHIEVEMENT_COOLDOWNS_KEY = "achievementCooldowns";
		SLOT_POSITIONS = new Set([
			1,
			2,
			3
		]);
		ISO_DATE_PREFIX_LENGTH = 10;
		JSON_INDENT_SPACES = 2;
		ACHIEVEMENT_DATE_KEYS = [
			"aboutMeSubmittedMonth",
			"visitPagesDate",
			"watchVideosDate",
			"readArticlesDate",
			"gameVaultDate",
			"watchVideosCompletedAt",
			"readArticlesCompletedAt",
			"relayLastCreateAt",
			"relayReactionsCompletedAt",
			"relayLastReactAt"
		];
		ACHIEVEMENT_MAX_NUMBER_KEYS = [
			"watchListingPage",
			"readListingPage",
			"relayReactListingPage",
			"relayReactCreditedCount"
		];
		ACHIEVEMENT_PATH_KEYS = [
			"watchVisitedPaths",
			"readVisitedPaths",
			"relayReactedPostIds"
		];
		ASCE_CACHE_KEY = "asceCommunityHours";
		ASCE_HOURS_URL = "https://raw.githubusercontent.com/MarvashMagalli/ASCE/main/stored_hours.json";
		ASCE_CONFIG_URL = "https://raw.githubusercontent.com/MarvashMagalli/ASCE/main/configAWA.json";
		ASCE_CACHE_TTL_MS = 15e5;
		ASCE_ERROR_TTL_MS = 18e5;
		ASCE_SAMPLE_MAX = 96;
		FETCH_TIMEOUT_MS = 8e3;
		inflightLookup = {};
		ASCE_TIMESTAMP_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;
		SNAPSHOT_KEY = "artifactSnapshot";
		USER_ARTIFACTS_ROOM_PATH = "/user-artifacts-room";
		CATEGORY_TO_GROUP = {
			twitchHive: "hive",
			twitchNexus: "nexus"
		};
		TWITCH_CLIENT_ID = "szzptip0rj2y93u9c4dxw51o5zqi12";
		TWITCH_SCOPES = ["user:read:follows"];
		TWITCH_ID_BASE = "https://id.twitch.tv";
		TWITCH_API_BASE = "https://api.twitch.tv/helix";
		TWITCH_HIVE_TEAM = "alienwarehive";
		TWITCH_NEXUS_TEAM = "alienwarenexus";
		TWITCH_FETCH_TIMEOUT_MS = 12e3;
		TWITCH_MANUAL_REFRESH_MIN_AGE_MS = 3e5;
		TWITCH_MANUAL_REFRESH_COOLDOWN_MS = 6e4;
		HelixHttpError = class extends Error {
			status;
			body;
			constructor(message, status, body) {
				super(message);
				this.status = status;
				this.body = body;
				this.name = "HelixHttpError";
			}
		};
		AUTH_KEY = "twitchHelixAuth";
		REFRESH_SKEW_MS = 6e4;
		FOLLOWS_CACHE_KEY = "twitchFollowedLogins";
		FOLLOWS_TTL_MS = 12e5;
		BATCH_SIZE = 100;
		TITLE_CACHE_KEY = "twitchStreamTitles";
		TITLE_CACHE_TTL_MS = 9e5;
		titleCache = {
			hydrated: false,
			entries: new Map(),
			persistTimer: void 0,
			inFlight: void 0,
			inFlightKey: ""
		};
		QUESTS_PATH = "/quests";
		TWITCH_HOST$1 = /(^|\.)twitch\.tv$/i;
		DOUBLE_ARP_GROUPS = new Set([
			"featured",
			"hive",
			"nexus"
		]);
		TEAMS_CACHE_KEY = "awaTwitchTeamRosters";
		manualRefreshGate = {
			lastAt: 0,
			timer: void 0
		};
		TITLE_ATTR = "data-ao-twitch-title";
		GAME_ATTR = "data-ao-twitch-game";
		FOLLOWING_ATTR = "data-ao-twitch-following";
		AUTH_HOST_ID = "ao-twitch-page-auth";
		TWITCH_HOST = /(^|\.)twitch\.tv$/i;
		MISSING_HELIX_RETRY_MS = 3e3;
		domWriteGate = { quiet: false };
		missingInfoRetry = { timer: void 0 };
		OFFICIAL_GIVEAWAYS_PATH = "/ucf/Giveaway";
		ESI_GIVEAWAY_PATH = "/esi/featured-tile-data/Giveaway";
		MAX_ESI_PAGES = 10;
		SHOW_GIVEAWAY_HREF = /\/ucf\/show\/(\d+)\/(?:[\w.-]+\/)*Giveaway\/([\w.-]+)/i;
		LISTING_PATH = /\/ucf\/Giveaway\/?$/i;
		IFRAME_WAIT_MS = 15e3;
		IFRAME_SETTLE_MS = 600;
		NOTIFY_LOG_KEY = "artifactOptimizerNotifyLog";
		NOTIFY_ICON = "https://raw.githubusercontent.com/UpDownLeftDie/AWA-Toolkit/main/icon.png";
		NOTIFY_TITLE = "AWA Toolkit";
		FIRED_KEEP_MS = 1728e5;
		ZOMBIE_MS = 864e5;
		SHOWROOM_PATH = "/user-artifacts-room";
		VAULT_PATH = "/game-vault";
		CONTROL_CENTER_PATH$1 = "/control-center";
		pendingTimers = new Map();
		notifyRuntime = {
			syncGeneration: 0,
			didBindWake: false,
			shouldForceGiveawayCheck: false
		};
		NOTIFY_KINDS = [
			"swap",
			"vault",
			"community",
			"giveaway"
		];
		GIVEAWAY_CHECK_MS = 9e5;
		SEEN_GIVEAWAY_KEEP = 300;
		STALE_MS = 216e5;
		SLOT_LOCK_STALE_MS = 3e5;
		ARP_LOG_STALE_MS = 216e5;
		FORCE_REFRESH_COOLDOWN_MS = 5e3;
		EQUIP_CONFIRM_RETRY_MS = 750;
		BATTLE_PASS_STALE_MS = 36e5;
		BATTLE_PASS_PENDING_STALE_MS = 12e4;
		COMMUNITY_EVENT_PENDING_STALE_MS = STALE_MS;
		CONTROL_CENTER_PATH = "/control-center";
		GAME_VAULT_PATH = "/marketplace/game-vault";
		MARKETPLACE_FRAGMENTS_PATH = "/marketplace/?type=fragment";
		ARP_LOG_PATH = "/account/arp-log";
		QUEST_SETUP_PATH = "/steam/questsetup";
		ARP_LOG_MAX_ROWS = 300;
		ARP_LOG_DEFAULT_DAYS = 7;
		ARP_LOG_LIVE_EVENT_DAYS = 14;
		BP_CLAIM_ALL_PENDING_KEY = "ao-bp-claim-all";
		BP_CLAIM_SKIP_ARP_VALUE = "skip-arp";
		gatheredCache = {};
		SKELETON_BAR_WIDTHS = [
			"88%",
			"72%",
			"64%",
			"48%"
		];
		ACTIVITY_LABELS = {
			timeOnSite: "Time on Site",
			steamQuests: "Steam Quests",
			watchTwitch: "Watch Twitch",
			dailyCalendar: "Daily Calendar",
			discordPoll: "Discord Poll",
			dailyQuests: "Daily / weekend quests",
			steamCommunityEvent: "Steam Community Event"
		};
		BREAKDOWN_LABELS = {
			...ACTIVITY_LABELS,
			dailyQuests: "Daily quests",
			weekendQuests: "Weekend quests",
			battlePassClaims: "Battle Pass claims"
		};
		DEFAULT_INLINE_PANEL_IDS = {
			equipId: "ao-inline-equip",
			openId: "ao-inline-open"
		};
	}));
	init_panels_D96hZtRD();
	init_client_D04v0D9J();
	var FILTER_STYLE_ID = "alienware-filter-styles";
	var FILTER_DIM_CLASS = "awa-filter-dimmed";
	var FILTER_STATE_ATTR = "data-awa-filter";
	function parseTimestamp(value) {
		const normalized = value.includes("T") ? value : value.replace(" ", "T");
		const ms = Date.parse(normalized);
		return Number.isNaN(ms) ? void 0 : ms;
	}
	function isGiveawayClosed(giveaway) {
		const timeElement = giveaway.querySelector(".community-giveaways__listing-row__time");
		const timeText = (timeElement?.textContent ?? "").replaceAll(/\s+/g, " ").trim();
		if (/\bclosed\b/i.test(timeText)) return true;
		const closeStamp = timeElement?.querySelector(".timeago-future")?.getAttribute("title");
		if (!closeStamp) return false;
		const closeMs = parseTimestamp(closeStamp);
		return closeMs !== void 0 && closeMs <= Date.now();
	}
	function isGiveawayEntered(giveaway) {
		return /you have entered this giveaway/i.test(giveaway.textContent);
	}
	function combineFilterMode(current, mode, isMatching) {
		if (!isMatching || mode === "off") return current;
		return mode === "hide" || current === "hide" ? "hide" : "dim";
	}
	function marketplaceFilterTarget(item) {
		return item.closest("[class*=\"marketplace-product-block-\"]") ?? item;
	}
	function applyFilterEffect(target, effect) {
		const previous = target.getAttribute(FILTER_STATE_ATTR);
		if (effect === "none") {
			if (previous === "hide") target.style.removeProperty("display");
			target.classList.remove(FILTER_DIM_CLASS);
			target.removeAttribute(FILTER_STATE_ATTR);
			return;
		}
		target.setAttribute(FILTER_STATE_ATTR, effect);
		target.classList.toggle(FILTER_DIM_CLASS, effect === "dim");
		if (effect === "hide") {
			target.style.display = "none";
			return;
		}
		if (previous === "hide") target.style.removeProperty("display");
	}
	function marketplaceFilterEffect(item, settings, userTier) {
		const text = item.textContent || "";
		const normalizedText = text.toLowerCase();
		let effect = "none";
		effect = combineFilterMode(effect, settings.outOfStock, normalizedText.includes("out of stock") || item.dataset.productInStock === "false");
		effect = combineFilterMode(effect, settings.claimed, normalizedText.includes("claimed"));
		const tierNumber = extractTier(text);
		effect = combineFilterMode(effect, settings.higherTier, tierNumber !== void 0 && tierNumber > userTier);
		return effect;
	}
	function giveawayFilterEffect(giveaway, settings, userTier) {
		let effect = "none";
		effect = combineFilterMode(effect, settings.closedGiveaways, isGiveawayClosed(giveaway));
		effect = combineFilterMode(effect, settings.enteredGiveaways, isGiveawayEntered(giveaway));
		const tierNumber = extractTier(giveaway.querySelector(".community-giveaways__listing-row__tier")?.textContent ?? "");
		effect = combineFilterMode(effect, settings.higherTier, tierNumber !== void 0 && tierNumber > userTier);
		return effect;
	}
	async function filterGiveaways() {
		const settings = await getSettings();
		const userTier = settings.userTier ?? 99;
		document.querySelectorAll(".community-giveaways__listing__row").forEach((giveaway) => {
			applyFilterEffect(giveaway, giveawayFilterEffect(giveaway, settings, userTier));
		});
	}
	async function filterMarketplace() {
		const settings = await getSettings();
		const userTier = settings.userTier ?? 99;
		document.querySelectorAll([
			".product-card.marketplace-product",
			".pointer.marketplace-game-small",
			".pointer.marketplace-game-large"
		].join(", ")).forEach((item) => {
			applyFilterEffect(marketplaceFilterTarget(item), marketplaceFilterEffect(item, settings, userTier));
		});
	}
	function ensureFilterStyles() {
		if (document.querySelector(`#${FILTER_STYLE_ID}`)) return;
		const style = document.createElement("style");
		style.id = FILTER_STYLE_ID;
		style.textContent = `
        .${FILTER_DIM_CLASS} {
          opacity: 0.4 !important;
          filter: grayscale(0.55);
        }
      `;
		(documentHead() ?? document.documentElement).append(style);
	}
	function watchPageFilters() {
		const currentPath = location.pathname;
		if (currentPath === "/community-giveaways") {
			new MutationObserver(() => {
				filterGiveaways();
			}).observe(document.body, {
				childList: true,
				subtree: true
			});
			filterGiveaways();
			return;
		}
		if (!currentPath.startsWith("/marketplace")) return;
		new MutationObserver(() => {
			filterMarketplace();
		}).observe(document.body, {
			childList: true,
			subtree: true
		});
		filterMarketplace();
	}
	function buildSettingsMenuStyles() {
		return `
      <style>
        #alienware-filter-settings-backdrop {
          display: none;
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.72);
          z-index: 10000;
        }
        #alienware-filter-settings {
          display: none;
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          background: #1a1a1a !important;
          background-color: #1a1a1a !important;
          opacity: 1 !important;
          color: #fff;
          padding: 20px;
          border-radius: 8px;
          border: 1px solid #333;
          z-index: 10001;
          min-width: 320px;
          max-width: min(460px, 94vw);
          box-shadow: 0 12px 40px rgba(0, 0, 0, 0.85);
          isolation: isolate;
        }
        #settings-title {
          color: #fff;
          font-size: 1.5em;
          font-weight: bold;
          margin-bottom: 15px;
        }
        #manualSetTier {
          color: white;
          padding: 2px;
          text-align: center;
        }
        #manualSetTier:disabled {
          color: grey;
        }
        .section-heading {
          color: #00bc8c;
          font-size: 1.1em;
          margin-bottom: 10px;
          font-weight: bold;
        }
        .setting {
          margin-bottom: 10px;
          margin-left: 15px;
        }
        .setting-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .setting-row .settingsLabel {
          display: inline;
          margin-bottom: 0;
          flex: 1;
        }
        .awa-filter-mode {
          background: #111;
          color: #fff;
          border: 1px solid #555;
          border-radius: 4px;
          padding: 3px 6px;
          min-width: 5.2em;
        }
        .settingsLabel {
          color: #fff;
          display: block;
          margin-bottom: 5px;
        }
        #saveFilterSettings {
          background: #00bc8c;
          color: #fff;
          border: none;
          padding: 5px 15px;
          border-radius: 4px;
          cursor: pointer;
        }
        #closeFilterSettings {
          background: #e74c3c;
          color: #fff;
          border: none;
          padding: 5px 15px;
          border-radius: 4px;
          margin-left: 10px;
          cursor: pointer;
        }
        .sr-only {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          border: 0;
        }
      </style>
    `;
	}
	function buildFilterModeOptions(mode) {
		return [
			["off", "Show"],
			["dim", "Dim"],
			["hide", "Hide"]
		].map(([value, label]) => `<option value="${value}" ${mode === value ? "selected" : ""}>${label}</option>`).join("");
	}
	function buildFilterModeRow(id, label, description, mode) {
		return `
                <div class="setting setting-row">
                  <label class="settingsLabel" for="${id}">${label}</label>
                  <select id="${id}" class="awa-filter-mode" aria-describedby="${id}Desc">
                    ${buildFilterModeOptions(mode)}
                  </select>
                  <span id="${id}Desc" class="sr-only">${description}</span>
                </div>`;
	}
	function buildGlobalSettingsSection(settings) {
		const isHigherTierOff = settings.higherTier === "off";
		return `
            <div class="settings-section" style="margin-bottom: 20px">
              <div role="heading" aria-level="2" class="section-heading">
                Global Settings
              </div>
              <div
                class="settings-group"
                role="group"
                aria-label="Global Filter Options">
                ${buildFilterModeRow("higherTier", "Higher Tier Content", "Show, dim, or hide content that requires a higher tier than yours", settings.higherTier)}
                <div class="setting">
                  <label class="settingsLabel">
                    <input type="checkbox" id="autoSyncTier" ${isHigherTierOff ? "disabled" : ""} ${settings.autoSyncTier ? "checked" : ""}
                    aria-describedby="autoSyncTierDesc"> Auto Sync Tier
                  </label>
                  <span id="autoSyncTierDesc" class="sr-only"
                    >If checked, tier restrictions will be automatically synced from
                    your profile</span
                  >
                </div>
                <div class="setting">
                  <label class="settingsLabel">
                    User tier:
                    <input id="manualSetTier" type="text" inputmode="numeric" pattern="[0-9]*" size="1" maxlength="2" ${isHigherTierOff || settings.autoSyncTier ? "disabled" : ""} value="${String(settings.userTier)}"
                    aria-describedby="manualSetTierDesc">
                  </label>
                  <span id="manualSetTierDesc" class="sr-only">
                    The user tier that is used to filter content on the site</span>
                </div>
              </div>
            </div>`;
	}
	function buildMarketplaceSettingsSection(settings) {
		return `
            <div class="settings-section" style="margin-bottom: 20px">
              <div role="heading" aria-level="2" class="section-heading">
                Marketplace &amp; Game Vault
              </div>
              <div
                class="settings-group"
                role="group"
                aria-label="Marketplace Options">
                ${buildFilterModeRow("outOfStock", "Out of Stock Items", "Show, dim, or hide marketplace items that are out of stock", settings.outOfStock)}
                ${buildFilterModeRow("claimed", "Claimed Items", "Show, dim, or hide marketplace items you have already claimed", settings.claimed)}
              </div>
            </div>`;
	}
	function buildGiveawaysSettingsSection(settings) {
		return `
            <div class="settings-section" style="margin-bottom: 20px">
              <div role="heading" aria-level="2" class="section-heading">
                Community Giveaways
              </div>
              <div
                class="settings-group"
                role="group"
                aria-label="Community Giveaway Options">
                ${buildFilterModeRow("closedGiveaways", "Closed Giveaways", "Show, dim, or hide giveaways that have ended", settings.closedGiveaways)}
                ${buildFilterModeRow("enteredGiveaways", "Entered Giveaways", "Show, dim, or hide giveaways you have already entered", settings.enteredGiveaways)}
              </div>
            </div>`;
	}
	function buildSettingsMenuHTML(settings) {
		return `
      <div id="alienware-filter-settings-backdrop" style="display: none" hidden></div>
      <div
        id="alienware-filter-settings"
        role="dialog"
        aria-labelledby="settings-title"
        aria-modal="true"
        hidden
        style="display: none">
        <div role="document">
          <div id="settings-title" role="heading" aria-level="1">Filter Settings</div>
          <form>
            ${buildGlobalSettingsSection(settings)}
            ${buildMarketplaceSettingsSection(settings)}
            ${buildGiveawaysSettingsSection(settings)}
            <div style="text-align: right">
              <button id="saveFilterSettings" type="submit">Save</button>
              <button id="closeFilterSettings" type="button">Close</button>
            </div>
          </form>
        </div>
      </div>
      ${buildSettingsMenuStyles()}
    `;
	}
	function isCheckboxChecked(id) {
		return document.querySelector(`#${id}`)?.checked ?? false;
	}
	function getFilterSettingsModal() {
		return document.querySelector("#alienware-filter-settings") ?? void 0;
	}
	function getFilterSettingsBackdrop() {
		return document.querySelector("#alienware-filter-settings-backdrop") ?? void 0;
	}
	function setFilterSettingsOpen(isOpen) {
		const modal = getFilterSettingsModal();
		if (!modal) return;
		const backdrop = getFilterSettingsBackdrop();
		modal.style.display = isOpen ? "block" : "none";
		modal.hidden = !isOpen;
		if (!backdrop) return;
		backdrop.style.display = isOpen ? "block" : "none";
		backdrop.hidden = !isOpen;
	}
	function readFilterModeFromForm(id, fallback) {
		const value = document.querySelector(`#${id}`)?.value;
		return isFilterMode(value) ? value : fallback;
	}
	function readSettingsFromForm() {
		const isAutoSyncTier = isCheckboxChecked("autoSyncTier");
		const higherTier = readFilterModeFromForm("higherTier", defaultSettings.higherTier);
		return {
			higherTier,
			autoSyncTier: isAutoSyncTier,
			outOfStock: readFilterModeFromForm("outOfStock", defaultSettings.outOfStock),
			claimed: readFilterModeFromForm("claimed", defaultSettings.claimed),
			closedGiveaways: readFilterModeFromForm("closedGiveaways", defaultSettings.closedGiveaways),
			enteredGiveaways: readFilterModeFromForm("enteredGiveaways", defaultSettings.enteredGiveaways),
			...!isAutoSyncTier && higherTier !== "off" && { userTier: Number(document.querySelector("#manualSetTier")?.value) }
		};
	}
	function bindSettingsMenuFocusTrap(modal) {
		modal.addEventListener("keydown", (event) => {
			if (event.key !== "Tab") return;
			const focusableElements = [...modal.querySelectorAll("button, input, select")];
			const firstFocusable = focusableElements[0];
			const lastFocusable = focusableElements.at(-1);
			if (firstFocusable === void 0 || lastFocusable === void 0) return;
			if (event.shiftKey) {
				if (document.activeElement === firstFocusable) {
					lastFocusable.focus();
					event.preventDefault();
				}
			} else if (document.activeElement === lastFocusable) {
				firstFocusable.focus();
				event.preventDefault();
			}
		});
	}
	function syncTierInputState() {
		const higherTier = readFilterModeFromForm("higherTier", defaultSettings.higherTier);
		const autoSync = document.querySelector("#autoSyncTier");
		const manualTier = document.querySelector("#manualSetTier");
		const isHigherTierOff = higherTier === "off";
		if (autoSync) autoSync.disabled = isHigherTierOff;
		if (manualTier) manualTier.disabled = isHigherTierOff || (autoSync?.checked ?? true);
	}
	function bindSettingsMenuEvents(modal) {
		document.querySelector("#higherTier")?.addEventListener("change", () => {
			syncTierInputState();
		});
		document.querySelector("#autoSyncTier")?.addEventListener("change", () => {
			syncTierInputState();
		});
		document.querySelector("#saveFilterSettings")?.addEventListener("click", (event) => {
			event.preventDefault();
			saveSettings(readSettingsFromForm());
			setFilterSettingsOpen(false);
			location.reload();
		});
		document.querySelector("#closeFilterSettings")?.addEventListener("click", () => {
			setFilterSettingsOpen(false);
		});
		getFilterSettingsBackdrop()?.addEventListener("click", () => {
			setFilterSettingsOpen(false);
		});
		document.addEventListener("keydown", (event) => {
			if (event.key === "Escape" && modal.style.display === "block") setFilterSettingsOpen(false);
		});
		bindSettingsMenuFocusTrap(modal);
	}
	async function createSettingsMenu() {
		if (document.querySelector("#alienware-filter-settings")) {
			setFilterSettingsOpen(false);
			return;
		}
		const settings = await getSettings();
		document.body.insertAdjacentHTML("beforeend", buildSettingsMenuHTML(settings));
		const modal = getFilterSettingsModal();
		if (!modal) return;
		setFilterSettingsOpen(false);
		bindSettingsMenuEvents(modal);
	}
	function addSettingsButton() {
		const menuList = document.querySelector(".nav-item-mus .dropdown-menu.dropdown-menu-end");
		if (!menuList || menuList.querySelector("[data-filter-settings-menu]")) return;
		const settingsItem = document.createElement("a");
		settingsItem.className = "dropdown-item";
		settingsItem.href = "#";
		settingsItem.dataset.filterSettingsMenu = "1";
		settingsItem.textContent = "Filter Settings";
		settingsItem.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();
			setFilterSettingsOpen(true);
		});
		menuList.insertBefore(settingsItem, menuList.lastElementChild);
	}
	function watchSettingsButton() {
		addSettingsButton();
		if (document.documentElement.dataset.awaFilterMenuWatch === "1") return;
		document.documentElement.dataset.awaFilterMenuWatch = "1";
		new MutationObserver(() => {
			if (!document.querySelector("[data-filter-settings-menu]")) addSettingsButton();
		}).observe(document.documentElement, {
			childList: true,
			subtree: true
		});
	}
	async function initFilters() {
		ensureFilterStyles();
		await createSettingsMenu();
		watchSettingsButton();
		if ((await getSettings()).autoSyncTier) await checkAndStoreTier();
		watchPageFilters();
	}
	var READING_KEY = "ucfReadingMode";
	var TABLES_KEY = "ucfClassicTables";
	var STYLE_ID = "awa-ucf-reading-mode-styles";
	var BAR_ID = "awa-ucf-reading-bar";
	var JUMP_ID = "awa-ucf-jump";
	var ACTION_ID = "awa-ucf-reading-action";
	var READING_CLASS = "awa-ucf-reading-mode";
	var TABLES_CLASS = "awa-ucf-classic-tables";
	var RULE_ROW_CLASS = "awa-ucf-table-rule";
	var UCF_POST_PATH = /\/ucf\/show\//i;
	var NAVBAR_OFFSET_PX = 80;
	var NAVBAR_OFFSET = `${String(NAVBAR_OFFSET_PX)}px`;
	var STICKY_GAP_PX = 8;
	var TABLE_SCOPE = ":is(.ucf__content, .discussion__op-content, .js-comments-post)";
	var DATA_TABLE = "table:has(:is(th + th, td + td))";
	var HEADER_PAD = /[\u{00A0}\u{2007}\u{202F}\u{3000}]+/gu;
	function isUcfPostPage() {
		return UCF_POST_PATH.test(location.pathname);
	}
	function isFlag(value) {
		return typeof value === "boolean";
	}
	async function isStoredFlag(key, isDefault) {
		const raw = await _GM.getValue(key);
		if (raw === void 0 || raw === null) return isDefault;
		if (isFlag(raw)) return raw;
		if (raw === "true" || raw === "1") return true;
		if (raw === "false" || raw === "0") return false;
		if (typeof raw === "string") try {
			return JSON.parse(raw) === true;
		} catch {
			return isDefault;
		}
		return isDefault;
	}
	async function loadLayoutState() {
		const [isReading, isClassicTables] = await Promise.all([isStoredFlag(READING_KEY, false), isStoredFlag(TABLES_KEY, true)]);
		return {
			isReading,
			isClassicTables
		};
	}
	function layoutStateFromDom() {
		return {
			isReading: document.documentElement.classList.contains(READING_CLASS),
			isClassicTables: document.documentElement.classList.contains(TABLES_CLASS)
		};
	}
	function buildReadingModeCss() {
		return `
    .forums__header:has(#${BAR_ID}) {
      min-height: 0 !important;
      height: auto !important;
      position: sticky;
      top: ${NAVBAR_OFFSET};
      z-index: 1020;
      background: #f7f8f8;
      border-bottom: 1px solid rgba(0, 0, 0, 0.08);
      padding: 0.45rem 0.25rem;
    }

    #${BAR_ID} {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 0.85rem 1.5rem;
      flex-wrap: wrap;
      width: 100%;
    }

    #${JUMP_ID} {
      margin-left: auto;
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .awa-ucf-jump__btn {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      margin: 0;
      padding: 0.28rem 0.65rem;
      border: 1px solid rgba(0, 0, 0, 0.12);
      border-radius: 999px;
      background: #fff;
      color: #282829;
      font-weight: 600;
      font-size: 0.82rem;
      line-height: 1.2;
      cursor: pointer;
    }

    .awa-ucf-jump__btn:hover,
    .awa-ucf-jump__btn:focus-visible {
      border-color: #00bc8c;
      color: #0a7a5c;
      outline: none;
    }

    .awa-ucf-jump__btn:focus-visible {
      outline: 2px solid #00bc8c;
      outline-offset: 2px;
    }

    .awa-ucf-reading-toggle {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 0.7rem;
      margin: 0;
      cursor: pointer;
      user-select: none;
      color: #282829;
      font-weight: 600;
      font-size: 0.95rem;
      line-height: 1.2;
    }

    .awa-ucf-reading-toggle__input {
      position: absolute;
      inset: 0;
      opacity: 0;
      margin: 0;
      width: 100%;
      height: 100%;
      cursor: pointer;
    }

    .awa-ucf-reading-toggle__switch {
      position: relative;
      flex: 0 0 auto;
      width: 2.6rem;
      height: 1.45rem;
      border-radius: 999px;
      background: #c5c8cc;
      box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12);
      transition: background-color 0.15s ease;
    }

    .awa-ucf-reading-toggle__switch::after {
      content: '';
      position: absolute;
      top: 0.15rem;
      left: 0.15rem;
      width: 1.15rem;
      height: 1.15rem;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
      transition: transform 0.15s ease;
    }

    .awa-ucf-reading-toggle:has(.awa-ucf-reading-toggle__input:focus-visible) .awa-ucf-reading-toggle__switch {
      outline: 2px solid #00bc8c;
      outline-offset: 2px;
    }

    .awa-ucf-reading-toggle:has(.awa-ucf-reading-toggle__input:checked) .awa-ucf-reading-toggle__switch {
      background: #00bc8c;
    }

    .awa-ucf-reading-toggle:has(.awa-ucf-reading-toggle__input:checked) .awa-ucf-reading-toggle__switch::after {
      transform: translateX(1.15rem);
    }

    .awa-ucf-reading-toggle__text {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }

    html.${READING_CLASS} .forums__header:has(#${BAR_ID}),
    html.${TABLES_CLASS} .forums__header:has(#${BAR_ID}) {
      background: #e8f7f2;
      border-bottom-color: #00bc8c;
    }

    html.${READING_CLASS} .row.forums-layout > .col-12.col-lg-4 {
      display: none !important;
    }

    html.${READING_CLASS} .row.forums-layout > .col-12.col-lg-8 {
      flex: 0 0 100% !important;
      max-width: 100% !important;
      width: 100% !important;
    }

    html.${READING_CLASS} :is(article.discussion__op, .js-comments-post) > .row {
      flex-wrap: wrap;
    }

    html.${READING_CLASS} :is(article.discussion__op, .js-comments-post) > .row > .col-lg-3.col-md-3 {
      flex: 0 0 100% !important;
      max-width: 100% !important;
      width: 100% !important;
      padding-top: 0.2rem;
      padding-bottom: 0;
    }

    html.${READING_CLASS} :is(article.discussion__op, .js-comments-post) > .row > .col-lg-9.col-md-9 {
      flex: 0 0 100% !important;
      max-width: 100% !important;
      width: 100% !important;
    }

    html.${READING_CLASS} :is(article.discussion__op, .js-comments-post) > .row > .col-lg-3.col-md-3 .user-avatar-container {
      max-height: none !important;
      display: flex !important;
      flex-direction: row !important;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem 0.7rem;
      width: auto !important;
      max-width: 100%;
      padding: 0.1rem 0 !important;
    }

    html.${READING_CLASS} :is(article.discussion__op, .js-comments-post) > .row > .col-lg-3.col-md-3 .user-avatar-container > .row {
      margin: 0 !important;
      width: auto !important;
      flex: 0 0 auto;
    }

    html.${READING_CLASS} :is(article.discussion__op, .js-comments-post) > .row > .col-lg-3.col-md-3 .user-avatar-container > .row:has(.profile-subtitle.images) {
      order: -1;
    }

    html.${READING_CLASS} :is(article.discussion__op, .js-comments-post) > .row > .col-lg-3.col-md-3 :is(.profile-username, .profile-subtitle) {
      text-align: left !important;
      padding: 0 !important;
    }

    html.${READING_CLASS} :is(article.discussion__op, .js-comments-post) > .row > .col-lg-3.col-md-3 .user-full-avatar {
      width: 2.5rem !important;
      height: 2.5rem !important;
      overflow: hidden;
    }

    html.${READING_CLASS} :is(article.discussion__op, .js-comments-post) > .row > .col-lg-3.col-md-3 .user-full-avatar :is(.user-avatar__layer, .user-avatar__sizer) {
      width: 100% !important;
      height: 100% !important;
      max-width: none !important;
      object-fit: cover;
    }

    html.${READING_CLASS} :is(article.discussion__op, .js-comments-post) > .row > .col-lg-3.col-md-3 .user-full-avatar .user-avatar__sizer {
      position: absolute !important;
      inset: 0;
    }

    html.${READING_CLASS} .ucf__content img[src*="user_badge"] {
      display: none;
    }

    html.${TABLES_CLASS} ${TABLE_SCOPE} figure:has(${DATA_TABLE}) {
      overflow-x: auto;
      max-width: 100%;
      margin: 0.85rem 0;
    }

    html.${TABLES_CLASS} ${TABLE_SCOPE} ${DATA_TABLE} {
      width: 100% !important;
      min-width: 36rem;
      border-collapse: collapse !important;
      background: #fff !important;
      color: #3a3a3a !important;
      border: 1px solid #5b9bd5 !important;
    }

    html.${TABLES_CLASS} ${TABLE_SCOPE} ${DATA_TABLE} :is(th, td) {
      border: 1px solid #5b9bd5 !important;
      padding: 0.5rem 0.7rem !important;
      vertical-align: top !important;
      color: #3a3a3a !important;
      background: #fff !important;
    }

    html.${TABLES_CLASS} ${TABLE_SCOPE} ${DATA_TABLE} th {
      color: #2e75b6 !important;
      text-align: center !important;
      font-weight: 700 !important;
    }

    html.${TABLES_CLASS} ${TABLE_SCOPE} ${DATA_TABLE} th strong {
      color: inherit !important;
      font-weight: 700 !important;
    }

    html.${TABLES_CLASS} ${TABLE_SCOPE} tr.${RULE_ROW_CLASS} {
      display: none !important;
    }

    html.${TABLES_CLASS} ${TABLE_SCOPE} table:not(:has(:is(th + th, td + td))) {
      border: none !important;
      width: auto !important;
      min-width: 0 !important;
      background: transparent !important;
    }

    html.${TABLES_CLASS} ${TABLE_SCOPE} table:not(:has(:is(th + th, td + td))) :is(th, td) {
      border: none !important;
      padding: 0.2rem 0 !important;
      background: transparent !important;
      color: inherit !important;
      text-align: inherit !important;
    }

    @media (prefers-reduced-motion: reduce) {
      .awa-ucf-reading-toggle__switch,
      .awa-ucf-reading-toggle__switch::after {
        transition: none;
      }
    }
  `;
	}
	function ensureStyles() {
		let style = document.querySelector(`#${STYLE_ID}`);
		if (!style) {
			style = document.createElement("style");
			style.id = STYLE_ID;
			(documentHead() ?? document.documentElement).append(style);
		}
		style.textContent = buildReadingModeCss();
	}
	function applyLayout(state) {
		document.documentElement.classList.toggle(READING_CLASS, state.isReading);
		document.documentElement.classList.toggle(TABLES_CLASS, state.isClassicTables);
	}
	function expandIconClass(isEnabled, extraClass) {
		const name = isEnabled ? "fa-compress" : "fa-expand";
		return extraClass ? `fa ${name} ${extraClass}` : `fa ${name}`;
	}
	function syncToggleUi(state) {
		const readingInput = document.querySelector(`#${BAR_ID} [data-awa-ucf-toggle="reading"]`);
		if (readingInput) readingInput.checked = state.isReading;
		const tablesInput = document.querySelector(`#${BAR_ID} [data-awa-ucf-toggle="tables"]`);
		if (tablesInput) tablesInput.checked = state.isClassicTables;
		const readingIcon = document.querySelector(`#${BAR_ID} [data-awa-ucf-icon="reading"]`);
		if (readingIcon) readingIcon.className = expandIconClass(state.isReading, "awa-ucf-reading-toggle__icon");
		const action = document.querySelector(`#${ACTION_ID}`);
		if (!action) return;
		action.setAttribute("aria-pressed", state.isReading ? "true" : "false");
		const actionIcon = action.querySelector("i");
		if (actionIcon) actionIcon.className = expandIconClass(state.isReading);
		const actionLabel = action.querySelector(".awa-ucf-reading-action-label");
		if (actionLabel) actionLabel.textContent = state.isReading ? "Exit reading mode" : "Reading mode";
	}
	async function persistLayout(state) {
		await Promise.all([_GM.setValue(READING_KEY, state.isReading), _GM.setValue(TABLES_KEY, state.isClassicTables)]);
	}
	async function setLayout(patch) {
		const next = {
			...layoutStateFromDom(),
			...patch
		};
		applyLayout(next);
		syncToggleUi(next);
		if (next.isClassicTables) prepareTables();
		await persistLayout(next);
	}
	function normalizeHeaderText(cell) {
		const walk = (node) => {
			if (node.nodeType === Node.TEXT_NODE && node.textContent) {
				node.textContent = node.textContent.replaceAll(HEADER_PAD, " ").replaceAll(/\s+/g, " ").trim();
				return;
			}
			if (node.nodeType === Node.ELEMENT_NODE) for (const child of node.childNodes) walk(child);
		};
		walk(cell);
	}
	function isRuleRow(row) {
		const text = row.textContent.replaceAll(/\s+/g, "");
		return text.length > 0 && !/\p{L}|\p{N}/u.test(text);
	}
	function prepareTables() {
		const rows = document.querySelectorAll(`${TABLE_SCOPE} tr`);
		for (const row of rows) row.classList.toggle(RULE_ROW_CLASS, isRuleRow(row));
		const headers = document.querySelectorAll(`${TABLE_SCOPE} th`);
		for (const header of headers) {
			if (header.dataset.awaUcfHeader === "1") continue;
			normalizeHeaderText(header);
			header.dataset.awaUcfHeader = "1";
		}
	}
	function createIcon(className) {
		const icon = document.createElement("i");
		icon.className = className;
		icon.setAttribute("aria-hidden", "true");
		return icon;
	}
	function buildSwitch(options) {
		const label = document.createElement("label");
		label.className = "awa-ucf-reading-toggle";
		label.title = options.title;
		const input = document.createElement("input");
		input.type = "checkbox";
		input.setAttribute("role", "switch");
		input.checked = options.isOn;
		input.className = "awa-ucf-reading-toggle__input";
		input.dataset.awaUcfToggle = options.toggle;
		input.setAttribute("aria-label", options.label);
		input.title = options.title;
		const switchUi = document.createElement("span");
		switchUi.className = "awa-ucf-reading-toggle__switch";
		switchUi.setAttribute("aria-hidden", "true");
		const text = document.createElement("span");
		text.className = "awa-ucf-reading-toggle__text";
		const icon = createIcon(options.iconClass);
		if (options.toggle === "reading") icon.dataset.awaUcfIcon = "reading";
		text.append(icon, document.createTextNode(options.label));
		label.append(input, text, switchUi);
		input.addEventListener("change", () => {
			if (options.toggle === "reading") {
				setLayout({ isReading: input.checked });
				return;
			}
			setLayout({ isClassicTables: input.checked });
		});
		return label;
	}
	function shouldReduceMotion() {
		return matchMedia("(prefers-reduced-motion: reduce)").matches;
	}
	function stickyOffsetPx() {
		return NAVBAR_OFFSET_PX + (document.querySelector(".forums__header")?.getBoundingClientRect().height ?? 0) + STICKY_GAP_PX;
	}
	function postTopElement() {
		return document.querySelector("article.discussion__op") ?? document.querySelector("[id^=\"post-content-\"]") ?? void 0;
	}
	function postBottomElement() {
		return document.querySelector(".discussion__op-actions") ?? document.querySelector("[id^=\"post-content-\"]") ?? void 0;
	}
	function scrollToPostEdge(edge) {
		const behavior = shouldReduceMotion() ? "auto" : "smooth";
		const target = edge === "top" ? postTopElement() : postBottomElement();
		if (!target) {
			scrollTo({
				top: edge === "top" ? 0 : document.documentElement.scrollHeight,
				behavior
			});
			return;
		}
		const top = scrollY + target.getBoundingClientRect().top - stickyOffsetPx();
		scrollTo({
			top: Math.max(0, top),
			behavior
		});
	}
	function buildJumpButton(edge, label, iconClass) {
		const button = document.createElement("button");
		button.type = "button";
		button.className = "awa-ucf-jump__btn";
		const description = edge === "top" ? "Jump to the top of this post" : "Jump to the bottom of this post";
		button.title = description;
		button.setAttribute("aria-label", description);
		button.append(createIcon(iconClass), document.createTextNode(` ${label}`));
		button.addEventListener("click", () => {
			scrollToPostEdge(edge);
		});
		return button;
	}
	function buildJumpControls() {
		const group = document.createElement("div");
		group.id = JUMP_ID;
		group.append(buildJumpButton("top", "Top", "fa fa-chevron-up"), buildJumpButton("bottom", "Bottom", "fa fa-chevron-down"));
		return group;
	}
	function buildReadingBar(state) {
		const bar = document.createElement("div");
		bar.id = BAR_ID;
		bar.append(buildSwitch({
			toggle: "reading",
			label: "Reading mode",
			title: "Hide the board list and compact author columns so the post uses the full width",
			isOn: state.isReading,
			iconClass: expandIconClass(state.isReading, "awa-ucf-reading-toggle__icon")
		}), buildSwitch({
			toggle: "tables",
			label: "Classic tables",
			title: "Restore table borders and header styling. The published forum view strips them",
			isOn: state.isClassicTables,
			iconClass: "fa fa-table awa-ucf-reading-toggle__icon"
		}), buildJumpControls());
		return bar;
	}
	function buildActionButton(state) {
		const button = document.createElement("button");
		button.type = "button";
		button.id = ACTION_ID;
		button.className = "btn btn-default";
		button.setAttribute("aria-pressed", state.isReading ? "true" : "false");
		button.title = "Reading mode";
		const icon = createIcon(expandIconClass(state.isReading));
		const label = document.createElement("span");
		label.className = "hidden-xs awa-ucf-reading-action-label";
		label.textContent = state.isReading ? "Exit reading mode" : "Reading mode";
		button.append(icon, document.createTextNode(" "), label);
		button.addEventListener("click", () => {
			setLayout({ isReading: !layoutStateFromDom().isReading });
		});
		return button;
	}
	function mountReadingBar(state) {
		if (document.querySelector(`#${BAR_ID}`)) {
			syncToggleUi(state);
			return;
		}
		const bar = buildReadingBar(state);
		const header = document.querySelector(".forums__header");
		if (header) {
			header.prepend(bar);
			return;
		}
		const title = document.querySelector(".discussion__op-title");
		if (title) {
			title.prepend(bar);
			return;
		}
		document.querySelector("article.discussion__op")?.prepend(bar);
	}
	function mountActionButton(state) {
		if (document.querySelector(`#${ACTION_ID}`)) {
			syncToggleUi(state);
			return;
		}
		const group = document.querySelector(".discussion__op-actions .btn-group");
		if (!group) return;
		group.append(buildActionButton(state));
	}
	function observeForRerender() {
		const root = document.querySelector("#main") ?? document.body;
		new MutationObserver(() => {
			const state = layoutStateFromDom();
			if (!document.querySelector(`#${BAR_ID}`) || !document.querySelector(`#${ACTION_ID}`)) {
				mountReadingBar(state);
				mountActionButton(state);
			}
			if (state.isClassicTables) prepareTables();
		}).observe(root, {
			childList: true,
			subtree: true
		});
	}
	async function initUcfReadingMode() {
		if (!isUcfPostPage()) return;
		ensureStyles();
		const state = await loadLayoutState();
		applyLayout(state);
		if (state.isClassicTables) prepareTables();
		mountReadingBar(state);
		mountActionButton(state);
		observeForRerender();
	}
	function waitForBody() {
		const existing = documentBody();
		if (existing) return Promise.resolve(existing);
		return new Promise((resolve) => {
			const observer = new MutationObserver(() => {
				const body = documentBody();
				if (!body) return;
				observer.disconnect();
				resolve(body);
			});
			observer.observe(document.documentElement, { childList: true });
		});
	}
	initArtifactOptimizer();
	await(waitForBody());
	await(initFilters());
	await(initUcfReadingMode());
})();
