import "bootstrap";
import "bootstrap/dist/css/bootstrap.css";

import Draggabilly from "draggabilly";
import * as html from "./ui/html";
import { ImageDetection } from "./utils/imageDetection";
import Input from "./utils/inputs";
import { timer } from "./utils/timer";

// Declare global chrome/browser APIs
declare const chrome: any;
declare const browser: any;

const canvas = <HTMLElement>html.get(`canvas`);

const DEFAULT_BUFFS_CONFIG: Record<string, string> = {
    patient: "Alt+1",
    mental: "Alt+2",
    quickstep: "Alt+3",
    heapup: "Alt+4",
    haste: "Alt+5",
    catsreflex: "Alt+6",
    cannonball: "Alt+7",
    beefup: "Alt+8",
    accuracy: "Alt+9",
    protect: "4",
    spiritfortune: "5",
    geburahtiphreth: "3",
    activationKey: "`",
    warningTime: "940000",
};

const DEFAULT_MENTALIST_CONFIG: Record<string, string> = {
    sandstorms: "Alt+3",
    lightningstorms: "Alt+2",
    blizzard: "Alt+1",
    meteoshower: "Alt+4",
    entanglingroots: "Alt+5",
    poisoncloud: "5",
    burningfield: "6",
    electrickshock: "4",
    electrickshockCount: "10",
    activationKey: "F4",
    interval: "1000",
};

class App {
    private canvas = canvas;
    private canvas2D!: HTMLCanvasElement;
    private ctx2D!: CanvasRenderingContext2D;

    private input = new Input(canvas);
    private timer_counter = 0;
    private timer_key_counter = new Map();
    private key_counter = 0;
    private keyIntervals = new Map<number, number>();
    private timelineIntervals = new Map<number, number>();
    private isFocused = false;
    private monsterDetection = new ImageDetection();
    private lastAltBuffTime = 0;
    private partySkillIntervals = new Map<string, number>();
    private buffPressCounter: number = 0;
    private buffWarningTimeout: number = -1;
    private buffWarningEnabled: boolean = false;
    private buffWarningBlinkInterval: number = -1;
    private buffWarningSoundInterval: number = -1;
    private currentLoadedConfig: string = "";
    private mentalistRoundRunning: boolean = false;

    // Timer Position variables
    private timerPositionX: number = -260; // X offset from right edge
    private timerPositionY: number = -180; // Y offset from top when positive, bottom when negative

    // Custom Timers
    private timers: {
        [key: string]: {
            timeout: number;
            startTime: number;
            duration: number;
            active: boolean;
        };
    } = {
        ranger: { timeout: -1, startTime: 0, duration: 240000, active: false }, // 4 min
        cheer: { timeout: -1, startTime: 0, duration: 600000, active: false }, // 10 min
        premium: {
            timeout: -1,
            startTime: 0,
            duration: 1800000,
            active: false,
        }, // 30 min
        exp: { timeout: -1, startTime: 0, duration: 3600000, active: false }, // 1 hr, repeating
    };
    private timerUpdateInterval: number = -1;
    private currentTimerAlert: string | null = null;
    private timerAlertTime: number = 0;

    constructor() {
        const container = html.toElement(html.container)!;
        document.body.appendChild(container);
        new Draggabilly(<Element>container, {});

        let interval = -1;
        const follow = <HTMLInputElement>html.get(`#input_follow`);
        follow.addEventListener("change", (event: Event) => {
            const target = event.target as HTMLInputElement;
            const enabled = target.checked;
            if (!enabled) {
                clearInterval(interval);
                return (interval = -1);
            }

            interval = setInterval(() => {
                this.input.send({ cast: 100, key: "z" });
            }, 5000);
        });

        // Buff warning toggle
        const buffWarningCheckbox = <HTMLInputElement>(
            html.get(`#input_buff_warning`)
        );
        buffWarningCheckbox.addEventListener("change", (event: Event) => {
            const target = event.target as HTMLInputElement;
            this.buffWarningEnabled = target.checked;

            if (this.buffWarningEnabled) {
                this.startBuffWarning();
            } else {
                this.clearBuffWarning();
            }
        });

        const button = <HTMLInputElement>html.get(`#cheats_add_timeline`);
        button.addEventListener("pointerdown", this.createTimer.bind(this));

        const button2 = <HTMLInputElement>html.get(`#cheats_add_key`);
        button2.addEventListener("pointerdown", this.createKey.bind(this));

        const buffsButton = <HTMLInputElement>html.get(`#cheats_open_buffs`);
        buffsButton.addEventListener(
            "pointerdown",
            this.openBuffsModal.bind(this),
        );

        const buffsModalClose = <HTMLInputElement>(
            html.get(`#cheats_buffs_modal_close`)
        );
        buffsModalClose.addEventListener(
            "click",
            this.closeBuffsModal.bind(this),
        );

        const buffsModal = <HTMLElement>html.get(`#cheats_buffs_modal`);
        buffsModal.addEventListener("click", (e: Event) => {
            if (e.target === buffsModal) {
                this.closeBuffsModal();
            }
        });

        const timersButton = <HTMLInputElement>html.get(`#cheats_open_timers`);
        timersButton.addEventListener(
            "pointerdown",
            this.openTimersModal.bind(this),
        );

        const timersModalClose = <HTMLInputElement>(
            html.get(`#cheats_timers_modal_close`)
        );
        timersModalClose.addEventListener(
            "click",
            this.closeTimersModal.bind(this),
        );

        const timersModal = <HTMLElement>html.get(`#cheats_timers_modal`);
        timersModal.addEventListener("click", (e: Event) => {
            if (e.target === timersModal) {
                this.closeTimersModal();
            }
        });

        const buffsSave = <HTMLInputElement>html.get(`#cheats_buffs_save`);
        buffsSave.addEventListener("click", this.saveBuffsConfig.bind(this));

        const partySkillsButton = <HTMLInputElement>(
            html.get(`#cheats_open_party_skills`)
        );
        partySkillsButton.addEventListener(
            "pointerdown",
            this.openPartySkillsModal.bind(this),
        );

        const partySkillsModalClose = <HTMLInputElement>(
            html.get(`#cheats_party_skills_modal_close`)
        );
        partySkillsModalClose.addEventListener(
            "click",
            this.closePartySkillsModal.bind(this),
        );

        const partySkillsModal = <HTMLElement>(
            html.get(`#cheats_party_skills_modal`)
        );
        partySkillsModal.addEventListener("click", (e: Event) => {
            if (e.target === partySkillsModal) {
                this.closePartySkillsModal();
            }
        });

        const partySkillsSave = <HTMLInputElement>(
            html.get(`#cheats_party_skills_save`)
        );
        partySkillsSave.addEventListener(
            "click",
            this.savePartySkillsConfig.bind(this),
        );

        const mentalistButton = <HTMLInputElement>(
            html.get(`#cheats_open_mentalist`)
        );
        mentalistButton.addEventListener(
            "pointerdown",
            this.openMentalistModal.bind(this),
        );

        const mentalistModalClose = <HTMLInputElement>(
            html.get(`#cheats_mentalist_modal_close`)
        );
        mentalistModalClose.addEventListener(
            "click",
            this.closeMentalistModal.bind(this),
        );

        const mentalistModal = <HTMLElement>html.get(`#cheats_mentalist_modal`);
        mentalistModal.addEventListener("click", (e: Event) => {
            if (e.target === mentalistModal) {
                this.closeMentalistModal();
            }
        });

        const mentalistSave = <HTMLInputElement>(
            html.get(`#cheats_mentalist_save`)
        );
        mentalistSave.addEventListener(
            "click",
            this.saveMentalistConfig.bind(this),
        );

        const saveButton = <HTMLInputElement>html.get(`#cheats_save_settings`);
        saveButton.addEventListener("click", this.saveSettings.bind(this));

        const loadButton = <HTMLInputElement>html.get(`#cheats_load_settings`);
        loadButton.addEventListener("click", this.loadSettings.bind(this));

        const deleteButton = <HTMLInputElement>(
            html.get(`#cheats_delete_settings`)
        );
        deleteButton.addEventListener("click", this.deleteSettings.bind(this));

        const toggleAllButton = <HTMLInputElement>(
            html.get(`#cheats_toggle_all`)
        );
        toggleAllButton.addEventListener(
            "pointerdown",
            this.toggleAll.bind(this),
        );

        const minimizeButton = <HTMLInputElement>html.get(`#cheats_minimize`);
        minimizeButton.addEventListener(
            "pointerdown",
            this.minimizeUI.bind(this),
        );

        const maximizeButton = <HTMLInputElement>html.get(`#cheats_maximize`);
        maximizeButton.addEventListener(
            "pointerdown",
            this.maximizeUI.bind(this),
        );

        this.updateConfigList();

        // Load buffs configuration on startup
        this.loadBuffsConfig();

        // Load party skills configuration on startup
        this.loadPartySkillsConfig();

        // Load mentalist configuration on startup
        this.loadMentalistConfig();

        container.addEventListener("pointerdown", () => {
            this.isFocused = true;
        });
        this.canvas.addEventListener("pointerdown", () => {
            if (!this.isFocused) return;

            this.isFocused = false;
            this.canvas.focus();
        });

        // Insert key combo trigger
        window.addEventListener("keydown", async (event: KeyboardEvent) => {
            // Close modals on Escape
            if (event.key === "Escape") {
                const buffsModal = <HTMLElement>html.get(`#cheats_buffs_modal`);
                if (buffsModal && buffsModal.style.display === "flex") {
                    this.closeBuffsModal();
                    return;
                }
                const partySkillsModal = <HTMLElement>(
                    html.get(`#cheats_party_skills_modal`)
                );
                if (
                    partySkillsModal &&
                    partySkillsModal.style.display === "flex"
                ) {
                    this.closePartySkillsModal();
                    return;
                }
                const mentalistModal = <HTMLElement>(
                    html.get(`#cheats_mentalist_modal`)
                );
                if (mentalistModal && mentalistModal.style.display === "flex") {
                    this.closeMentalistModal();
                    return;
                }
            }

            if (this.isFocused) return; // Don't trigger if UI is focused

            // Handle timer hotkeys (F9-F12)
            if (event.key === "F9") {
                event.preventDefault();
                this.startTimer("ranger");
                return;
            }
            if (event.key === "F10") {
                event.preventDefault();
                this.startTimer("cheer");
                return;
            }
            if (event.key === "F11") {
                event.preventDefault();
                this.startTimer("premium");
                return;
            }
            if (event.key === "F12") {
                event.preventDefault();
                this.startTimer("exp");
                return;
            }

            // Check party skills hotkeys
            this.checkPartySkillHotkey(event);

            // Check mentalist trigger hotkey
            this.checkMentalistHotkey(event);

            // Check buff activation key (only works for ringmaster config)
            const buffConfig = this.getBuffsConfig();
            const activationKey = buffConfig.activationKey || "`";
            if (event.key === activationKey) {
                // Only trigger buffs if current config contains "ringmaster" (case-insensitive)
                if (
                    this.currentLoadedConfig
                        .toLowerCase()
                        .includes("ringmaster")
                ) {
                    event.preventDefault();

                    // Reset buff warning timer if enabled
                    if (this.buffWarningEnabled) {
                        this.clearBuffWarning();
                        this.startBuffWarning();
                    }

                    this.triggerBuffsWithPause();
                }
            }

            if (event.key === "Tab") {
                event.preventDefault();
                // Press Tab key in game
                await this.input.send({ cast: 100, key: "Tab" });
                await timer(100);
                // Then press Z key
                await this.input.send({ cast: 100, key: "z" });
                await timer(100);
                // Then toggle all timers/keys
                this.toggleAll();
            }
            if (event.key === "Alt") {
                event.preventDefault();
                this.detectAndClickMonster();
            }
        });

        const target = <HTMLInputElement>html.get(`#cheats_target`);
        target.addEventListener("pointerdown", async () => {
            target.classList.remove("btn-primary");
            target.classList.add("btn-secondary");
            await this.searchTarget();
            target.classList.remove("btn-secondary");
            target.classList.add("btn-primary");
        });

        // Initialize maximize button color
        this.updateMaximizeButtonColor();

        this.create2DCanvas();

        // Load monster template image
        this.loadMonsterTemplate();
    }

    private createTimer() {
        const timer_counter_save = this.timer_counter++;

        const cheats_container = <HTMLElement>html.get(`#cheats_collapse`);
        const timer = html.toElement(html.collapseTimeline(timer_counter_save));
        cheats_container?.appendChild(timer);

        const button = <HTMLInputElement>(
            html.get(`#timeline_${timer_counter_save}_add`)
        );
        button.addEventListener(
            "pointerdown",
            this.createTimerKey.bind(this, timer_counter_save),
        );

        const button2 = <HTMLInputElement>(
            html.get(`#timeline_${timer_counter_save}_add_click`)
        );
        button2.addEventListener(
            "pointerdown",
            this.createClickKey.bind(this, timer_counter_save),
        );

        const removeButton = <HTMLInputElement>(
            html.get(`#timeline_${timer_counter_save}_remove`)
        );
        removeButton.addEventListener("click", function () {
            const parentElement = this.closest(`[id^="input_timeline_"]`);
            if (parentElement) {
                parentElement.remove();
            }
        });

        const block = <HTMLInputElement>(
            html.get(`#timeline_${timer_counter_save}_on`)
        );
        block?.addEventListener("change", (event: Event) => {
            const target = event.target as HTMLInputElement;

            const id = timer_counter_save;
            const duration = html.getInput(`timeline_${id}_time`)!.value;
            if (Number(duration) <= 0) return (target.checked = false);

            this.onCheckboxChange(event);

            const enabled = target.checked;
            if (!enabled) {
                const existingInterval =
                    this.timelineIntervals.get(timer_counter_save);
                if (existingInterval) {
                    clearInterval(existingInterval);
                    this.timelineIntervals.delete(timer_counter_save);
                }
                return;
            }

            const keys_blocks = <HTMLInputElement[]>(
                html.getAll(`div[name="input_timeline_${id}_timer"]`)
            );
            const keys = [...keys_blocks].map((block) => {
                const key = (<HTMLInputElement>(
                    block.querySelector(`input[name="key"]`)
                ))?.value;
                const cast = (<HTMLInputElement>(
                    block.querySelector(`input[name="cast"]`)
                ))?.value;

                const x = (<HTMLInputElement>(
                    block.querySelector(`input[name="x"]`)
                ))?.value;
                const y = (<HTMLInputElement>(
                    block.querySelector(`input[name="y"]`)
                ))?.value;

                if (key && cast && key !== "" && cast !== "") {
                    return { cast: +cast, key };
                }

                if (x && y && x !== "" && y !== "") {
                    return { x: +x, y: +y, cast: 100 };
                }
            });

            const interval = setInterval(() => {
                keys.forEach((data) => {
                    this.input.send(data!);
                });
            }, Number(duration));
            this.timelineIntervals.set(timer_counter_save, interval);
        });
    }

    private createTimerKey(timer_counter_save: number) {
        const key_counter_save =
            this.timer_key_counter.get(timer_counter_save) || 0;
        this.timer_key_counter.set(timer_counter_save, key_counter_save + 1);

        const cheats_container = <HTMLElement>(
            html.get(`#timeline_${timer_counter_save}_collapse`)
        );

        const timer = html.toElement(
            html.input_timeline_group(
                `timeline_${timer_counter_save}_timer`,
                `timeline_${timer_counter_save}_timer_${key_counter_save}`,
            ),
        );

        cheats_container?.appendChild(timer);

        const button = <HTMLInputElement>(
            html.get(
                `#input_timeline_${timer_counter_save}_timer_${key_counter_save}_remove`,
            )
        );
        button.addEventListener("pointerdown", function (event: Event) {
            const target = event.target as HTMLInputElement;
            const block = target.getAttribute("data-block-id");
            (<HTMLElement>html.get(`#${block}`)).remove();
        });
    }

    private createClickKey(timer_counter_save: number) {
        const key_counter_save =
            this.timer_key_counter.get(timer_counter_save) || 0;
        this.timer_key_counter.set(timer_counter_save, key_counter_save + 1);

        const cheats_container = <HTMLElement>(
            html.get(`#timeline_${timer_counter_save}_collapse`)
        );

        const timer = html.toElement(
            html.click_timeline_group(
                `timeline_${timer_counter_save}_timer`,
                `timeline_${timer_counter_save}_timer_${key_counter_save}`,
            ),
        );

        cheats_container?.appendChild(timer);

        const button = <HTMLInputElement>(
            html.get(
                `#input_timeline_${timer_counter_save}_timer_${key_counter_save}_remove`,
            )
        );
        button.addEventListener("pointerdown", function (event: Event) {
            const target = event.target as HTMLInputElement;
            const block = target.getAttribute("data-block-id");
            (<HTMLElement>html.get(`#${block}`)).remove();
        });

        const button2 = <HTMLInputElement>(
            html.get(
                `#input_timeline_${timer_counter_save}_timer_${key_counter_save}_pos`,
            )
        );

        let enabled = true;
        button2.addEventListener("pointerdown", (event: Event) => {
            if (!enabled) return;
            enabled = false;

            const canvas = this.canvas;

            const id = (e: string) =>
                `input_timeline_${timer_counter_save}_timer_${key_counter_save}_${e}`;
            const input_x = html.getInput(id("x"))!;
            const input_y = html.getInput(id("y"))!;

            const update_pos = (event: MouseEvent) => {
                const x = event.offsetX;
                const y = event.offsetY;

                input_x.value = x.toString();
                input_y.value = y.toString();
            };

            function remove() {
                canvas.removeEventListener("pointermove", update_pos);
                canvas.removeEventListener("pointerdown", remove);
                enabled = true;
            }

            canvas.addEventListener("pointermove", update_pos);
            canvas.addEventListener("pointerdown", remove);
        });
    }

    private createKey() {
        const key_counter_save = this.key_counter++;
        const cheats_container = <HTMLElement>html.get(`#cheats_collapse`);
        const timer = html.toElement(html.input_key_group(key_counter_save))!;
        cheats_container?.appendChild(timer);

        // Setup keyboard capture for the key input
        const keyInput = <HTMLInputElement>(
            html.get(`#input_${key_counter_save}_key`)
        );
        if (keyInput) {
            this.setupKeyInputCapture(keyInput);
        }

        const block = <HTMLInputElement>(
            html.get(`#input_${key_counter_save}_on`)
        );
        block?.addEventListener("change", (event: Event) => {
            this.onCheckboxChange(event);

            const target = event.target as HTMLInputElement;
            const enabled = target.checked;
            if (!enabled) {
                const existingInterval =
                    this.keyIntervals.get(key_counter_save);
                if (existingInterval) {
                    clearInterval(existingInterval);
                    this.keyIntervals.delete(key_counter_save);
                }
                // Update button colors when toggling off
                this.updateMaximizeButtonColor();
                return;
            }

            const id = key_counter_save;
            const duration = html.getInput(`input_${id}_time`)!.value;
            const cast = html.getInput(`input_${id}_cast`)!.value;
            const key = html.getInput(`input_${id}_key`)!.value;

            if (key.indexOf("TAB") !== -1) {
                let done = false;
                const target = <HTMLInputElement>html.get(`#cheats_target`);
                const interval = setInterval(async () => {
                    if (done) return;
                    done = true;
                    await this.attackTarget(target, {
                        count: Number(duration),
                        key: key.replace("TAB+", ""),
                        cast: Number(cast),
                    });
                    done = false;
                }, 100);
                this.keyIntervals.set(key_counter_save, interval);
            } else {
                const interval = setInterval(() => {
                    this.input.send({ cast: +cast, key });
                }, Number(duration));
                this.keyIntervals.set(key_counter_save, interval);
            }

            // Update button colors when toggling on
            this.updateMaximizeButtonColor();
        });

        const removeButton = <HTMLInputElement>(
            html.get(`#input_${key_counter_save}_remove`)
        );
        removeButton.addEventListener("click", () => {
            const blockId = removeButton.getAttribute("data-block-id");
            const parentElement = document.getElementById(blockId!);
            if (parentElement) {
                parentElement.remove();
                // Update button colors when removing a key
                this.updateMaximizeButtonColor();
            }
        });
    }

    // Setup keyboard capture for individual key input fields
    private setupKeyInputCapture(inputElement: HTMLInputElement) {
        // Add focus event to indicate recording mode
        inputElement.addEventListener("focus", () => {
            inputElement.placeholder = "Press key...";
            inputElement.style.backgroundColor = "#fff3cd";
        });

        inputElement.addEventListener("blur", () => {
            inputElement.placeholder = "click & press key";
            inputElement.style.backgroundColor = "";
        });

        // Capture keyboard input
        inputElement.addEventListener("keydown", (e: KeyboardEvent) => {
            e.preventDefault();
            e.stopPropagation();

            // Don't capture if it's Escape
            if (e.key === "Escape") {
                inputElement.blur();
                return;
            }

            // Build key combination string
            const parts: string[] = [];

            if (e.ctrlKey) parts.push("Ctrl");
            if (e.altKey) parts.push("Alt");
            if (e.shiftKey) parts.push("Shift");

            // Get the main key
            let mainKey = e.key;

            // Handle special keys
            if (mainKey === " ") {
                mainKey = "Space";
            } else if (mainKey === "Tab") {
                mainKey = "TAB";
            } else if (mainKey === "Enter") {
                mainKey = "Enter";
            } else if (mainKey.length === 1) {
                // Single character keys - use uppercase for letters
                mainKey = mainKey.toUpperCase();
            } else if (mainKey.startsWith("F") && mainKey.length <= 3) {
                // Function keys like F1, F2, etc.
                mainKey = mainKey;
            } else if (
                [
                    "Insert",
                    "Delete",
                    "Home",
                    "End",
                    "PageUp",
                    "PageDown",
                    "ArrowUp",
                    "ArrowDown",
                    "ArrowLeft",
                    "ArrowRight",
                ].includes(mainKey)
            ) {
                // Allow navigation keys
                mainKey = mainKey;
            } else if (mainKey === "Backquote" || mainKey === "`") {
                mainKey = "`";
            } else if (
                mainKey.length > 1 &&
                !["Alt", "Control", "Shift", "Meta"].includes(mainKey)
            ) {
                // For other special keys
                mainKey = mainKey;
            }

            // Only add main key if it's not a modifier
            if (
                mainKey !== "Alt" &&
                mainKey !== "Control" &&
                mainKey !== "Shift" &&
                mainKey !== "Meta"
            ) {
                parts.push(mainKey);
            }

            // Update input value
            if (parts.length > 0) {
                inputElement.value = parts.join("+");
            }

            // Blur after capturing
            setTimeout(() => {
                inputElement.blur();
            }, 100);
        });
    }

    private openBuffsModal() {
        const modal = <HTMLElement>html.get(`#cheats_buffs_modal`);
        modal.style.display = "flex";
        this.loadBuffsConfig();
        this.setupBuffKeyboardCapture();
    }

    private closeBuffsModal() {
        const modal = <HTMLElement>html.get(`#cheats_buffs_modal`);
        modal.style.display = "none";
    }

    private openTimersModal() {
        const modal = <HTMLElement>html.get(`#cheats_timers_modal`);
        modal.style.display = "flex";

        // Add event listeners for timer buttons
        this.setupTimerButtons();
    }

    private closeTimersModal() {
        const modal = <HTMLElement>html.get(`#cheats_timers_modal`);
        modal.style.display = "none";
    }

    private setupTimerButtons() {
        const timerTypes = ["ranger", "cheer", "premium", "exp"];

        timerTypes.forEach((type) => {
            const startBtn = <HTMLButtonElement>(
                html.get(`#timer_${type}_start`)
            );
            const stopBtn = <HTMLButtonElement>html.get(`#timer_${type}_stop`);

            startBtn.onclick = () => this.startTimer(type);
            stopBtn.onclick = () => this.stopTimer(type);
        });

        // Setup timer position input listeners
        const positionXInput = <HTMLInputElement>html.get(`#timer_position_x`);
        const positionYInput = <HTMLInputElement>html.get(`#timer_position_y`);

        if (positionXInput) {
            positionXInput.addEventListener("change", (e: Event) => {
                const target = e.target as HTMLInputElement;
                this.timerPositionX = Number(target.value) || -260;
            });
            positionXInput.addEventListener("input", (e: Event) => {
                const target = e.target as HTMLInputElement;
                this.timerPositionX = Number(target.value) || -260;
            });
        }

        if (positionYInput) {
            positionYInput.addEventListener("change", (e: Event) => {
                const target = e.target as HTMLInputElement;
                this.timerPositionY = Number(target.value) || 180;
            });
            positionYInput.addEventListener("input", (e: Event) => {
                const target = e.target as HTMLInputElement;
                this.timerPositionY = Number(target.value) || 180;
            });
        }

        // Start updating displays
        this.startTimerDisplayUpdate();
    }

    private startTimer(type: string) {
        const timer = this.timers[type];
        if (timer.active) return;

        timer.active = true;
        timer.startTime = Date.now();

        timer.timeout = window.setTimeout(() => {
            this.onTimerExpire(type);
        }, timer.duration);

        this.updateTimerDisplay(type);
    }

    private stopTimer(type: string) {
        const timer = this.timers[type];
        if (!timer.active) return;

        timer.active = false;
        if (timer.timeout !== -1) {
            clearTimeout(timer.timeout);
            timer.timeout = -1;
        }

        this.updateTimerDisplay(type);
    }

    private onTimerExpire(type: string) {
        const timer = this.timers[type];
        timer.active = false;
        timer.timeout = -1;

        // Show notification
        this.showTimerNotification(type);

        // If exp timer, restart it
        if (type === "exp") {
            setTimeout(() => this.startTimer("exp"), 1000); // Small delay to prevent immediate restart
        }

        this.updateTimerDisplay(type);
    }

    private showTimerNotification(type: string) {
        const messages = {
            ranger: "Ranger Buff expired! Recast Devastating Sting.",
            cheer: " expired! Reapply cheer.",
            premium: "Premium Buff expired! Renew premium.",
            exp: "Exp Grind Reminder: Check your experience gains and buffs!",
        };

        const voiceMessages = {
            ranger: "Ranger Buff is ready",
            cheer: "Cheers is expired",
            premium: "Premium Buff is Expired",
            exp: "Exp Grind Compute",
        };

        const message =
            messages[type as keyof typeof messages] || "Timer expired!";
        const voiceMessage =
            voiceMessages[type as keyof typeof voiceMessages] ||
            "Timer expired";

        // Voice alert - repeat 5 times with background music
        if ("speechSynthesis" in window) {
            // Play background music
            this.playBackgroundMusic();

            // Repeat voice message 5 times
            for (let i = 0; i < 5; i++) {
                setTimeout(() => {
                    const utterance = new SpeechSynthesisUtterance(
                        voiceMessage,
                    );
                    speechSynthesis.speak(utterance);
                }, i * 2000); // 2 second intervals
            }
        }

        // Visual flash on canvas (no browser notifications)
        this.flashTimerAlert(message);
    }

    private flashTimerAlert(message: string) {
        // Store the message for the visual indicator
        this.currentTimerAlert = message;
        this.timerAlertTime = Date.now();

        // Clear after 10 seconds
        setTimeout(() => {
            if (this.currentTimerAlert === message) {
                this.currentTimerAlert = null;
            }
        }, 10000);
    }

    private startTimerDisplayUpdate() {
        if (this.timerUpdateInterval !== -1) return;

        this.timerUpdateInterval = window.setInterval(() => {
            Object.keys(this.timers).forEach((type) => {
                this.updateTimerDisplay(type);
            });
            this.drawTimerIndicator();
        }, 1000);
    }

    private drawTimerIndicator() {
        if (!this.ctx2D || !this.canvas2D) return;

        const ctx = this.ctx2D;
        const width = this.canvas2D.width;
        const height = this.canvas2D.height;

        // Clear previous drawings (or just the indicator area)
        // For simplicity, we'll redraw everything, but in practice, you might want to clear only the indicator area

        const indicatorWidth = 320;
        const indicatorHeight = 170;
        const x = width + this.timerPositionX;
        const y =
            this.timerPositionY >= 0
                ? this.timerPositionY
                : height + this.timerPositionY;

        // Enhanced semi-transparent background
        ctx.fillStyle = "rgba(0, 0, 0, 0.92)";
        ctx.fillRect(x, y, indicatorWidth, indicatorHeight);

        // Add a glow effect with shadow
        ctx.shadowColor = "rgba(255, 255, 255, 0.35)";
        ctx.shadowBlur = 10;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        // Enhanced border
        ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, indicatorWidth, indicatorHeight);

        // Clear shadow for text
        ctx.shadowColor = "rgba(0, 0, 0, 0)";
        ctx.shadowBlur = 0;

        // Title - larger and bolder
        ctx.fillStyle = "white";
        ctx.font = "bold 20px Arial";
        ctx.textBaseline = "top";
        ctx.fillText("TIMERS", x + 12, y + 10);

        let lineY = y + 42;
        let hasActive = false;

        // Draw active timers
        Object.entries(this.timers).forEach(([type, timer]) => {
            if (timer.active) {
                hasActive = true;
                const elapsed = Date.now() - timer.startTime;
                const remaining = Math.max(0, timer.duration - elapsed);
                const minutes = Math.floor(remaining / 60000);
                const seconds = Math.floor((remaining % 60000) / 1000);

                const label = type.charAt(0).toUpperCase() + type.slice(1);
                const text = `${label}: ${minutes}:${seconds.toString().padStart(2, "0")}`;

                // Row background improves readability over busy scenes.
                ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
                ctx.fillRect(x + 10, lineY - 1, indicatorWidth - 20, 26);

                // Color based on remaining time with enhanced brightness
                if (remaining < 60000) {
                    ctx.fillStyle = "#FF4D4D"; // Brighter red
                } else if (remaining < 300000) {
                    ctx.fillStyle = "#FFB347"; // Brighter orange
                } else {
                    ctx.fillStyle = "#66FF66"; // Brighter green
                }

                ctx.font = "bold 16px Arial";
                ctx.textBaseline = "top";
                ctx.fillText(text, x + 14, lineY + 4);
                lineY += 30;
            }
        });

        if (!hasActive) {
            ctx.fillStyle = "#D0D0D0";
            ctx.font = "italic 14px Arial";
            ctx.textBaseline = "top";
            ctx.fillText("No active timers", x + 12, lineY);
        }

        // Draw alert if any
        if (this.currentTimerAlert) {
            const timeSinceAlert = Date.now() - this.timerAlertTime;
            if (timeSinceAlert < 10000) {
                // Show for 10 seconds
                ctx.fillStyle = "#FFF176"; // Bright yellow
                ctx.font = "bold 13px Arial";
                ctx.textBaseline = "top";
                const alertY = y + indicatorHeight - 22;
                ctx.fillText(
                    "⚠ ALERT: " + this.currentTimerAlert,
                    x + 12,
                    alertY,
                );
            } else {
                this.currentTimerAlert = null;
            }
        }
    }

    private updateTimerDisplay(type: string) {
        const timer = this.timers[type];
        const display = <HTMLElement>html.get(`#timer_${type}_display`);

        if (!timer.active) {
            display.textContent = "Inactive";
            display.style.color = "#6b7280";
            display.style.fontWeight = "700";
            return;
        }

        const elapsed = Date.now() - timer.startTime;
        const remaining = Math.max(0, timer.duration - elapsed);
        const minutes = Math.floor(remaining / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);

        display.textContent = `${minutes}:${seconds.toString().padStart(2, "0")}`;

        // Color coding
        if (remaining < 60000) {
            // < 1 min
            display.style.color = "#dc2626";
        } else if (remaining < 300000) {
            // < 5 min
            display.style.color = "#d97706";
        } else {
            display.style.color = "#15803d";
        }

        display.style.fontWeight = "800";
    }

    private getBuffsConfig(): Record<string, string> {
        return {
            patient:
                (<HTMLInputElement>html.get(`#buff_patient`))?.value ||
                DEFAULT_BUFFS_CONFIG.patient,
            mental:
                (<HTMLInputElement>html.get(`#buff_mental`))?.value ||
                DEFAULT_BUFFS_CONFIG.mental,
            quickstep:
                (<HTMLInputElement>html.get(`#buff_quickstep`))?.value ||
                DEFAULT_BUFFS_CONFIG.quickstep,
            heapup:
                (<HTMLInputElement>html.get(`#buff_heapup`))?.value ||
                DEFAULT_BUFFS_CONFIG.heapup,
            haste:
                (<HTMLInputElement>html.get(`#buff_haste`))?.value ||
                DEFAULT_BUFFS_CONFIG.haste,
            catsreflex:
                (<HTMLInputElement>html.get(`#buff_catsreflex`))?.value ||
                DEFAULT_BUFFS_CONFIG.catsreflex,
            cannonball:
                (<HTMLInputElement>html.get(`#buff_cannonball`))?.value ||
                DEFAULT_BUFFS_CONFIG.cannonball,
            beefup:
                (<HTMLInputElement>html.get(`#buff_beefup`))?.value ||
                DEFAULT_BUFFS_CONFIG.beefup,
            accuracy:
                (<HTMLInputElement>html.get(`#buff_accuracy`))?.value ||
                DEFAULT_BUFFS_CONFIG.accuracy,
            protect:
                (<HTMLInputElement>html.get(`#buff_protect`))?.value ||
                DEFAULT_BUFFS_CONFIG.protect,
            spiritfortune:
                (<HTMLInputElement>html.get(`#buff_spiritfortune`))?.value ||
                DEFAULT_BUFFS_CONFIG.spiritfortune,
            geburahtiphreth:
                (<HTMLInputElement>html.get(`#buff_geburahtiphreth`))?.value ||
                DEFAULT_BUFFS_CONFIG.geburahtiphreth,
            activationKey:
                (<HTMLInputElement>html.get(`#buff_activation_key`))?.value ||
                DEFAULT_BUFFS_CONFIG.activationKey,
            warningTime:
                (<HTMLInputElement>html.get(`#buff_warning_time`))?.value ||
                DEFAULT_BUFFS_CONFIG.warningTime,
        };
    }

    private loadBuffsConfig() {
        const saved = localStorage.getItem("flyff_bot_buffs");
        const config = saved
            ? {
                  ...DEFAULT_BUFFS_CONFIG,
                  ...JSON.parse(saved),
              }
            : DEFAULT_BUFFS_CONFIG;

        Object.keys(config).forEach((key) => {
            // Handle special cases with underscores in HTML IDs
            let htmlId = `#buff_${key}`;
            if (key === "activationKey") {
                htmlId = "#buff_activation_key";
            } else if (key === "warningTime") {
                htmlId = "#buff_warning_time";
            }

            const input = <HTMLInputElement>html.get(htmlId);
            if (input) {
                input.value = config[key] || "";
            }
        });
    }

    private saveBuffsConfig() {
        const config = this.getBuffsConfig();
        localStorage.setItem("flyff_bot_buffs", JSON.stringify(config));
        this.closeBuffsModal();
    }

    private setupBuffKeyboardCapture() {
        const buffInputIds = [
            "buff_patient",
            "buff_mental",
            "buff_quickstep",
            "buff_heapup",
            "buff_haste",
            "buff_catsreflex",
            "buff_cannonball",
            "buff_beefup",
            "buff_accuracy",
            "buff_protect",
            "buff_spiritfortune",
            "buff_geburahtiphreth",
            "buff_activation_key",
        ];

        buffInputIds.forEach((inputId) => {
            const input = <HTMLInputElement>html.get(`#${inputId}`);
            if (!input) return;

            // Remove existing listeners to avoid duplicates
            const newInput = input.cloneNode(true) as HTMLInputElement;
            input.parentNode?.replaceChild(newInput, input);

            // Add focus event to indicate recording mode
            newInput.addEventListener("focus", () => {
                newInput.placeholder = "Press key combination...";
                newInput.style.backgroundColor = "#fff3cd";
            });

            newInput.addEventListener("blur", () => {
                newInput.placeholder = "e.g. Alt+1";
                newInput.style.backgroundColor = "";
            });

            // Capture keyboard input
            newInput.addEventListener("keydown", (e: KeyboardEvent) => {
                e.preventDefault();
                e.stopPropagation();

                // Don't capture if it's Escape (let it close modal)
                if (e.key === "Escape") {
                    newInput.blur();
                    return;
                }

                // Build key combination string
                const parts: string[] = [];

                if (e.altKey) parts.push("Alt");
                if (e.ctrlKey) parts.push("Ctrl");
                if (e.shiftKey) parts.push("Shift");

                // Get the main key
                let mainKey = e.key;

                // Handle special keys
                if (mainKey === " ") {
                    mainKey = "Space";
                } else if (mainKey === "Tab") {
                    mainKey = "Tab";
                } else if (mainKey === "Enter") {
                    mainKey = "Enter";
                } else if (mainKey === "Escape") {
                    mainKey = "Escape";
                } else if (mainKey.length > 1) {
                    // For other special keys, use as is (like ArrowUp, etc.)
                    // But for function keys, we might want to format differently
                    if (mainKey.startsWith("F") && mainKey.length <= 3) {
                        // Function keys like F1, F2, etc.
                        mainKey = mainKey;
                    } else {
                        // Skip keys like ArrowUp, ArrowDown, etc. that don't make sense for buffs
                        return;
                    }
                }

                // Only add main key if it's not a modifier
                if (
                    mainKey !== "Alt" &&
                    mainKey !== "Control" &&
                    mainKey !== "Shift" &&
                    mainKey !== "Meta"
                ) {
                    parts.push(mainKey);
                }

                // Update input value
                if (parts.length > 0) {
                    newInput.value = parts.join("+");
                    // Auto-save to localStorage (but don't close modal)
                    const config = this.getBuffsConfig();
                    localStorage.setItem(
                        "flyff_bot_buffs",
                        JSON.stringify(config),
                    );
                }

                // Blur after capturing
                setTimeout(() => {
                    newInput.blur();
                }, 100);
            });
        });
    }

    // Party Skills Methods
    private openPartySkillsModal() {
        const modal = <HTMLElement>html.get(`#cheats_party_skills_modal`);
        modal.style.display = "flex";
        this.loadPartySkillsConfig();
        this.setupPartySkillsKeyboardCapture();
    }

    private closePartySkillsModal() {
        const modal = <HTMLElement>html.get(`#cheats_party_skills_modal`);
        modal.style.display = "none";
    }

    private getPartySkillsConfig(): Record<
        string,
        { location: string; pressed: string }
    > {
        return {
            linked_attack: {
                location:
                    (<HTMLInputElement>(
                        html.get(`#party_skill_linked_attack_location`)
                    ))?.value || "",
                pressed:
                    (<HTMLInputElement>(
                        html.get(`#party_skill_linked_attack_pressed`)
                    ))?.value || "",
            },
            global_attack: {
                location:
                    (<HTMLInputElement>(
                        html.get(`#party_skill_global_attack_location`)
                    ))?.value || "",
                pressed:
                    (<HTMLInputElement>(
                        html.get(`#party_skill_global_attack_pressed`)
                    ))?.value || "",
            },
            lucky_drop: {
                location:
                    (<HTMLInputElement>(
                        html.get(`#party_skill_lucky_drop_location`)
                    ))?.value || "",
                pressed:
                    (<HTMLInputElement>(
                        html.get(`#party_skill_lucky_drop_pressed`)
                    ))?.value || "",
            },
            gift_box: {
                location:
                    (<HTMLInputElement>(
                        html.get(`#party_skill_gift_box_location`)
                    ))?.value || "",
                pressed:
                    (<HTMLInputElement>(
                        html.get(`#party_skill_gift_box_pressed`)
                    ))?.value || "",
            },
        };
    }

    private loadPartySkillsConfig() {
        const saved = localStorage.getItem("flyff_bot_party_skills");
        if (saved) {
            const config = JSON.parse(saved);
            Object.keys(config).forEach((key) => {
                const skillConfig = config[key];
                // Handle new format with location and pressed keys
                if (typeof skillConfig === "object" && skillConfig !== null) {
                    const locationInput = <HTMLInputElement>(
                        html.get(`#party_skill_${key}_location`)
                    );
                    const pressedInput = <HTMLInputElement>(
                        html.get(`#party_skill_${key}_pressed`)
                    );
                    if (locationInput) {
                        locationInput.value = skillConfig.location || "";
                    }
                    if (pressedInput) {
                        pressedInput.value = skillConfig.pressed || "";
                    }
                } else {
                    // Handle old format (single key) for backwards compatibility
                    const locationInput = <HTMLInputElement>(
                        html.get(`#party_skill_${key}_location`)
                    );
                    if (locationInput && skillConfig) {
                        locationInput.value = skillConfig;
                    }
                }
            });
        }
    }

    private savePartySkillsConfig() {
        const config = this.getPartySkillsConfig();
        localStorage.setItem("flyff_bot_party_skills", JSON.stringify(config));
        this.closePartySkillsModal();
    }

    private setupPartySkillsKeyboardCapture() {
        const partySkillInputIds = [
            "party_skill_linked_attack_location",
            "party_skill_linked_attack_pressed",
            "party_skill_global_attack_location",
            "party_skill_global_attack_pressed",
            "party_skill_lucky_drop_location",
            "party_skill_lucky_drop_pressed",
            "party_skill_gift_box_location",
            "party_skill_gift_box_pressed",
        ];

        partySkillInputIds.forEach((inputId) => {
            const input = <HTMLInputElement>html.get(`#${inputId}`);
            if (!input) return;

            // Remove existing listeners to avoid duplicates
            const newInput = input.cloneNode(true) as HTMLInputElement;
            input.parentNode?.replaceChild(newInput, input);

            // Add focus event to indicate recording mode
            newInput.addEventListener("focus", () => {
                newInput.placeholder = "Press key combination...";
                newInput.style.backgroundColor = "#fff3cd";
            });

            newInput.addEventListener("blur", () => {
                const originalPlaceholder = inputId.includes("location")
                    ? "e.g. Alt+1"
                    : "e.g. Insert";
                newInput.placeholder = originalPlaceholder;
                newInput.style.backgroundColor = "";
            });

            // Capture keyboard input
            newInput.addEventListener("keydown", (e: KeyboardEvent) => {
                e.preventDefault();
                e.stopPropagation();

                // Don't capture if it's Escape (let it close modal)
                if (e.key === "Escape") {
                    newInput.blur();
                    return;
                }

                // Build key combination string
                const parts: string[] = [];

                if (e.altKey) parts.push("Alt");
                if (e.ctrlKey) parts.push("Ctrl");
                if (e.shiftKey) parts.push("Shift");

                // Get the main key
                let mainKey = e.key;

                // Handle special keys
                if (mainKey === " ") {
                    mainKey = "Space";
                } else if (mainKey === "Tab") {
                    mainKey = "Tab";
                } else if (mainKey === "Enter") {
                    mainKey = "Enter";
                } else if (mainKey.length > 1) {
                    // For function keys like F1, F2, etc.
                    if (mainKey.startsWith("F") && mainKey.length <= 3) {
                        mainKey = mainKey;
                    } else {
                        // Allow special keys like Insert, Home, PageUp, PageDown, Delete, End
                        // These are commonly used for party skills
                        mainKey = mainKey;
                    }
                }

                // Only add main key if it's not a modifier
                if (
                    mainKey !== "Alt" &&
                    mainKey !== "Control" &&
                    mainKey !== "Shift" &&
                    mainKey !== "Meta"
                ) {
                    parts.push(mainKey);
                }

                // Update input value
                if (parts.length > 0) {
                    newInput.value = parts.join("+");
                    // Auto-save to localStorage (but don't close modal)
                    const config = this.getPartySkillsConfig();
                    localStorage.setItem(
                        "flyff_bot_party_skills",
                        JSON.stringify(config),
                    );
                }

                // Blur after capturing
                setTimeout(() => {
                    newInput.blur();
                }, 100);
            });
        });
    }

    private checkPartySkillHotkey(event: KeyboardEvent) {
        const config = this.getPartySkillsConfig();

        // Build current key combination
        const parts: string[] = [];
        if (event.altKey) parts.push("Alt");
        if (event.ctrlKey) parts.push("Ctrl");
        if (event.shiftKey) parts.push("Shift");

        let mainKey = event.key;
        if (mainKey === " ") {
            mainKey = "Space";
        } else if (mainKey.startsWith("F") && mainKey.length <= 3) {
            // Function keys
            mainKey = mainKey;
        }

        if (
            mainKey !== "Alt" &&
            mainKey !== "Control" &&
            mainKey !== "Shift" &&
            mainKey !== "Meta"
        ) {
            parts.push(mainKey);
        }

        const currentCombo = parts.join("+");

        // Check each party skill's pressed key
        if (
            config.linked_attack.pressed &&
            currentCombo === config.linked_attack.pressed
        ) {
            event.preventDefault();
            this.triggerPartySkill("linked_attack", 44);
        } else if (
            config.global_attack.pressed &&
            currentCombo === config.global_attack.pressed
        ) {
            event.preventDefault();
            this.triggerPartySkill("global_attack", 42);
        } else if (
            config.lucky_drop.pressed &&
            currentCombo === config.lucky_drop.pressed
        ) {
            event.preventDefault();
            this.triggerPartySkill("lucky_drop", 7);
        } else if (
            config.gift_box.pressed &&
            currentCombo === config.gift_box.pressed
        ) {
            event.preventDefault();
            this.triggerPartySkill("gift_box", 7);
        }
    }

    // Mentalist Methods
    private openMentalistModal() {
        const modal = <HTMLElement>html.get(`#cheats_mentalist_modal`);
        modal.style.display = "flex";
        this.loadMentalistConfig();
        this.setupMentalistKeyboardCapture();
    }

    private closeMentalistModal() {
        const modal = <HTMLElement>html.get(`#cheats_mentalist_modal`);
        modal.style.display = "none";
    }

    private getMentalistConfig(): Record<string, string> {
        return {
            sandstorms:
                (<HTMLInputElement>html.get(`#mentalist_sandstorms`))?.value ||
                DEFAULT_MENTALIST_CONFIG.sandstorms,
            lightningstorms:
                (<HTMLInputElement>html.get(`#mentalist_lightningstorms`))
                    ?.value || DEFAULT_MENTALIST_CONFIG.lightningstorms,
            blizzard:
                (<HTMLInputElement>html.get(`#mentalist_blizzard`))?.value ||
                DEFAULT_MENTALIST_CONFIG.blizzard,
            meteoshower:
                (<HTMLInputElement>html.get(`#mentalist_meteoshower`))?.value ||
                DEFAULT_MENTALIST_CONFIG.meteoshower,
            entanglingroots:
                (<HTMLInputElement>html.get(`#mentalist_entanglingroots`))
                    ?.value || DEFAULT_MENTALIST_CONFIG.entanglingroots,
            poisoncloud:
                (<HTMLInputElement>html.get(`#mentalist_poisoncloud`))?.value ||
                DEFAULT_MENTALIST_CONFIG.poisoncloud,
            burningfield:
                (<HTMLInputElement>html.get(`#mentalist_burningfield`))
                    ?.value || DEFAULT_MENTALIST_CONFIG.burningfield,
            electrickshock:
                (<HTMLInputElement>html.get(`#mentalist_electrickshock`))
                    ?.value || DEFAULT_MENTALIST_CONFIG.electrickshock,
            electrickshockCount:
                (<HTMLInputElement>html.get(`#mentalist_electrickshock_count`))
                    ?.value || DEFAULT_MENTALIST_CONFIG.electrickshockCount,
            activationKey:
                (<HTMLInputElement>html.get(`#mentalist_activation_key`))
                    ?.value || DEFAULT_MENTALIST_CONFIG.activationKey,
            interval:
                (<HTMLInputElement>html.get(`#mentalist_interval`))?.value ||
                DEFAULT_MENTALIST_CONFIG.interval,
        };
    }

    private loadMentalistConfig() {
        const saved = localStorage.getItem("flyff_bot_mentalist");
        const config = saved
            ? {
                  ...DEFAULT_MENTALIST_CONFIG,
                  ...JSON.parse(saved),
              }
            : DEFAULT_MENTALIST_CONFIG;

        Object.keys(config).forEach((key) => {
            let htmlId = `#mentalist_${key}`;
            if (key === "activationKey") {
                htmlId = "#mentalist_activation_key";
            }

            const input = <HTMLInputElement>html.get(htmlId);
            if (input) {
                input.value = config[key] || "";
            }
        });
    }

    private saveMentalistConfig() {
        const config = this.getMentalistConfig();
        const intervalNumber = Math.max(100, Number(config.interval) || 1000);
        const electricShockCountNumber = Math.max(
            1,
            Math.floor(Number(config.electrickshockCount) || 10),
        );
        config.interval = intervalNumber.toString();
        config.electrickshockCount = electricShockCountNumber.toString();

        localStorage.setItem("flyff_bot_mentalist", JSON.stringify(config));

        const intervalInput = <HTMLInputElement>html.get(`#mentalist_interval`);
        if (intervalInput) {
            intervalInput.value = config.interval;
        }

        const countInput = <HTMLInputElement>(
            html.get(`#mentalist_electrickshock_count`)
        );
        if (countInput) {
            countInput.value = config.electrickshockCount;
        }

        this.closeMentalistModal();
    }

    private setupMentalistKeyboardCapture() {
        const mentalistInputIds = [
            "mentalist_sandstorms",
            "mentalist_lightningstorms",
            "mentalist_blizzard",
            "mentalist_meteoshower",
            "mentalist_entanglingroots",
            "mentalist_poisoncloud",
            "mentalist_burningfield",
            "mentalist_electrickshock",
            "mentalist_activation_key",
        ];

        mentalistInputIds.forEach((inputId) => {
            const input = <HTMLInputElement>html.get(`#${inputId}`);
            if (!input) return;

            const newInput = input.cloneNode(true) as HTMLInputElement;
            input.parentNode?.replaceChild(newInput, input);

            newInput.addEventListener("focus", () => {
                newInput.placeholder = "Press key combination...";
                newInput.style.backgroundColor = "#fff3cd";
            });

            newInput.addEventListener("blur", () => {
                newInput.style.backgroundColor = "";
            });

            newInput.addEventListener("keydown", (e: KeyboardEvent) => {
                e.preventDefault();
                e.stopPropagation();

                if (e.key === "Escape") {
                    newInput.blur();
                    return;
                }

                const combo = this.buildKeyCombo(e);
                if (!combo) {
                    return;
                }

                newInput.value = combo;

                const config = this.getMentalistConfig();
                localStorage.setItem(
                    "flyff_bot_mentalist",
                    JSON.stringify(config),
                );

                setTimeout(() => {
                    newInput.blur();
                }, 100);
            });
        });

        const intervalInput = <HTMLInputElement>html.get(`#mentalist_interval`);
        if (intervalInput) {
            intervalInput.onchange = () => {
                const config = this.getMentalistConfig();
                const intervalNumber = Math.max(
                    100,
                    Number(config.interval) || 1000,
                );
                config.interval = intervalNumber.toString();
                intervalInput.value = config.interval;
                localStorage.setItem(
                    "flyff_bot_mentalist",
                    JSON.stringify(config),
                );
            };
        }

        const countInput = <HTMLInputElement>(
            html.get(`#mentalist_electrickshock_count`)
        );
        if (countInput) {
            countInput.onchange = () => {
                const config = this.getMentalistConfig();
                const electricShockCountNumber = Math.max(
                    1,
                    Math.floor(Number(config.electrickshockCount) || 10),
                );
                config.electrickshockCount =
                    electricShockCountNumber.toString();
                countInput.value = config.electrickshockCount;
                localStorage.setItem(
                    "flyff_bot_mentalist",
                    JSON.stringify(config),
                );
            };
        }
    }

    private checkMentalistHotkey(event: KeyboardEvent) {
        const config = this.getMentalistConfig();
        const activationKey = (config.activationKey || "").trim();
        if (!activationKey) return;

        const currentCombo = this.buildKeyCombo(event);
        if (!currentCombo) return;

        if (currentCombo === activationKey) {
            event.preventDefault();
            this.triggerMentalistRound();
        }
    }

    private async triggerMentalistRound() {
        if (this.mentalistRoundRunning) {
            return;
        }

        this.mentalistRoundRunning = true;

        const config = this.getMentalistConfig();
        const interval = Math.max(100, Number(config.interval) || 1000);
        const singleCastSkillOrder = [
            "sandstorms",
            "lightningstorms",
            "blizzard",
            "meteoshower",
            "entanglingroots",
            "poisoncloud",
            "burningfield",
        ];
        const electricShockKey = (config.electrickshock || "").trim();
        const electricShockInterval = 600;
        const electricShockCount = Math.max(
            1,
            Math.floor(Number(config.electrickshockCount) || 10),
        );

        try {
            for (let round = 0; round < 2; round++) {
                for (const skillName of singleCastSkillOrder) {
                    const skillKey = (config[skillName] || "").trim();
                    if (!skillKey) {
                        continue;
                    }

                    await this.input.send({ cast: 100, key: skillKey });
                    await timer(interval);
                }

                if (electricShockKey) {
                    for (let i = 0; i < electricShockCount; i++) {
                        await this.input.send({
                            cast: 100,
                            key: electricShockKey,
                        });
                        if (i < electricShockCount - 1) {
                            await timer(electricShockInterval);
                        }
                    }
                }
            }
        } finally {
            this.mentalistRoundRunning = false;
        }
    }

    private buildKeyCombo(event: KeyboardEvent): string {
        const parts: string[] = [];

        if (event.altKey) parts.push("Alt");
        if (event.ctrlKey) parts.push("Ctrl");
        if (event.shiftKey) parts.push("Shift");

        let mainKey = event.key;

        if (mainKey === " ") {
            mainKey = "Space";
        } else if (mainKey.length === 1) {
            mainKey = mainKey.toUpperCase();
        }

        if (
            mainKey === "Alt" ||
            mainKey === "Control" ||
            mainKey === "Shift" ||
            mainKey === "Meta"
        ) {
            return "";
        }

        parts.push(mainKey);
        return parts.join("+");
    }

    private async triggerPartySkill(skillName: string, pressCount: number) {
        // Check if this skill is already running
        if (this.partySkillIntervals.has(skillName)) {
            console.log(`${skillName} is already running`);
            return;
        }

        const config = this.getPartySkillsConfig();
        const skillConfig = config[skillName];

        if (
            !skillConfig ||
            !skillConfig.location ||
            skillConfig.location.trim() === ""
        ) {
            console.log(`No location key configured for ${skillName}`);
            return;
        }

        console.log(
            `Triggering ${skillName} - ${pressCount} times with 500ms interval using location key: ${skillConfig.location}`,
        );

        let count = 0;
        const interval = setInterval(async () => {
            if (count >= pressCount) {
                clearInterval(interval);
                this.partySkillIntervals.delete(skillName);
                console.log(`${skillName} completed`);
                return;
            }

            await this.input.send({ cast: 500, key: skillConfig.location });
            count++;
        }, 500);

        this.partySkillIntervals.set(skillName, interval);
    }

    private onCheckboxChange(event: Event) {
        const target = event.target as HTMLInputElement;
        const block = target.getAttribute("data-block-id");
        const enabled = target.checked;

        const block_element = document.getElementById(block!);

        const notCheckboxes = block_element?.querySelectorAll(
            `input:not([type="checkbox"])`,
        )!;
        notCheckboxes.forEach((input) => {
            (<HTMLInputElement>input).disabled = enabled;
        });

        const notLocked = block_element?.querySelectorAll(
            `button:not(.cant_lock)`,
        )!;
        notLocked.forEach((input) => {
            (<HTMLButtonElement>input).disabled = enabled;
        });

        // Update maximize button color when checkbox changes
        this.updateMaximizeButtonColor();
    }

    private searchTarget() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        const centerX = width / 2;
        const centerY = height / 2;

        let done = false;
        let [x, x2, y, y2] = [0, 0, 0, 0];

        const time = new Date().getTime();

        return new Promise((resolve) => {
            this.input.cursorMutation = () => {
                this.input.mouseClickEmmit(x, y);
                done = true;
                this.input.cursorMutation = new Function();

                (<any>window).timeout = new Date().getTime() - time;

                resolve(true);
            };

            (async () => {
                this.ctx2D.clearRect(0, 0, width, height);
                this.ctx2D.moveTo(centerX, centerY);
                this.ctx2D.beginPath();

                for (let angle = 0.01; angle < 72; angle += 0.01) {
                    x2 = centerX + (10 + 5 * angle) * Math.cos(angle);
                    y2 = centerY + (10 + 5 * angle) * Math.sin(angle);

                    if (x2 < 0 || y2 < 0) continue;
                    if (x2 > width || y2 > height) continue;
                    if (Math.hypot(x2 - x, y2 - y) < 7) continue;

                    [x, y] = [x2, y2];

                    this.ctx2D.arc(x, y, 3, 0, 2 * Math.PI);
                    this.ctx2D.strokeStyle = "#fff";
                    this.ctx2D.stroke();

                    await this.input.mouseMoveEmmit(x, y);

                    if (done) break;
                }

                this.ctx2D.closePath();

                this.input.cursorMutation = new Function();

                timer(1000).then(() =>
                    this.ctx2D.clearRect(0, 0, width, height),
                );

                (<any>window).timeout = new Date().getTime() - time;

                resolve(false);
            })();
        });
    }

    private async attackTarget(
        target: HTMLInputElement,
        data: {
            count: number;
            key: string;
            cast: number;
        },
    ) {
        target.classList.remove("btn-primary");
        target.classList.add("btn-secondary");

        if (await this.searchTarget()) {
            await timer(500);
            // Press Tab key first to target the monster
            await this.input.send({ cast: 100, key: "Tab" });
            await timer(100);
            // Then press Z key
            await this.input.send({ cast: 100, key: "z" });
            await timer(100);
            // Then continue with the configured skill key
            for (let i = 0; i < data.count; i++) {
                await this.input.send({ cast: data.cast, key: data.key });
            }
        }

        target.classList.remove("btn-secondary");
        target.classList.add("btn-primary");
    }

    private async triggerBuffsWithPause() {
        // Check if cooldown is active (1 second = 1000ms)
        const now = Date.now();
        const cooldownPeriod = 1000; // 1 second in milliseconds

        if (now - this.lastAltBuffTime < cooldownPeriod) {
            const remainingTime = Math.ceil(
                (cooldownPeriod - (now - this.lastAltBuffTime)) / 1000,
            );
            console.log(
                `Alt buff is on cooldown. Please wait ${remainingTime} seconds.`,
            );
            return;
        }

        // Increment buff press counter
        this.buffPressCounter++;

        // Reset counter after 2nd press
        if (this.buffPressCounter >= 2) {
            this.buffPressCounter = 0;
        }

        // Update the last buff time
        this.lastAltBuffTime = now;

        // Store which features were active before pausing
        const activeKeys: Array<{ id: string; checkbox: HTMLInputElement }> =
            [];
        const activeTimelines: Array<{
            id: string;
            checkbox: HTMLInputElement;
        }> = [];
        let followWasActive = false;

        // Collect active keys
        const keyBlocks = <HTMLElement[]>html.getAll(`div[name="input_key"]`);
        keyBlocks.forEach((block) => {
            const id = block.id.replace("input_", "");
            const checkbox = <HTMLInputElement>html.get(`#input_${id}_on`);
            if (checkbox && checkbox.checked) {
                activeKeys.push({ id, checkbox });
                // Uncheck to pause
                checkbox.checked = false;
                checkbox.dispatchEvent(new Event("change"));
            }
        });

        // Collect active timelines
        const timelineBlocks = <HTMLElement[]>(
            html.getAll(`div[name="input_timeline"]`)
        );
        timelineBlocks.forEach((block) => {
            const id = block.id.replace("input_timeline_", "");
            const checkbox = <HTMLInputElement>html.get(`#timeline_${id}_on`);
            if (checkbox && checkbox.checked) {
                activeTimelines.push({ id, checkbox });
                // Uncheck to pause
                checkbox.checked = false;
                checkbox.dispatchEvent(new Event("change"));
            }
        });

        // Check follow checkbox
        const followCheckbox = <HTMLInputElement>html.get(`#input_follow`);
        if (followCheckbox && followCheckbox.checked) {
            followWasActive = true;
            followCheckbox.checked = false;
            followCheckbox.dispatchEvent(new Event("change"));
        }

        // Wait a bit for intervals to clear
        await timer(100);

        // Execute buffs
        await this.triggerBuffs();

        // Wait a bit after buffs complete
        await timer(100);

        // Restore active keys
        activeKeys.forEach(({ checkbox }) => {
            checkbox.checked = true;
            checkbox.dispatchEvent(new Event("change"));
        });

        // Restore active timelines
        activeTimelines.forEach(({ checkbox }) => {
            checkbox.checked = true;
            checkbox.dispatchEvent(new Event("change"));
        });

        // Restore follow if it was active
        if (followWasActive && followCheckbox) {
            followCheckbox.checked = true;
            followCheckbox.dispatchEvent(new Event("change"));
        }
    }

    private async triggerBuffs() {
        // Get all configured buffs from the modal inputs
        const buffConfig = this.getBuffsConfig();
        const buffs: Array<{ key: string }> = [];

        // Define buff order
        const buffOrder = [
            "patient",
            "mental",
            "quickstep",
            "heapup",
            "haste",
            "catsreflex",
            "cannonball",
            "beefup",
            "accuracy",
            "protect",
            "spiritfortune",
            "geburahtiphreth",
        ];

        // Collect buffs that have keys configured
        buffOrder.forEach((buffName) => {
            const key = buffConfig[buffName];
            if (key && key.trim() !== "") {
                buffs.push({ key: key.trim() });
            }
        });

        // If no buffs configured, use default combo (backward compatibility)
        if (buffs.length === 0) {
            // Default: Press ALT+1 through ALT+9 with 500ms interval
            for (let i = 1; i <= 9; i++) {
                await this.input.send({ cast: 500, key: `Alt+${i}` });
            }
        } else {
            // Trigger all configured buffs with 500ms interval
            for (const buff of buffs) {
                await this.input.send({ cast: 500, key: buff.key });
            }
        }
    }

    private playWarningSound() {
        try {
            const audioContext = new (
                window.AudioContext || (window as any).webkitAudioContext
            )();

            // Create oscillator for aggressive alarm sound
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);

            // Set frequency higher and use square wave for harsh sound
            oscillator.frequency.value = 1200;
            oscillator.type = "square";

            // Set volume (max)
            gainNode.gain.setValueAtTime(1.0, audioContext.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(
                0.01,
                audioContext.currentTime + 0.3,
            );

            // Play sound
            oscillator.start(audioContext.currentTime);
            oscillator.stop(audioContext.currentTime + 0.3);

            // Play rapid beeps for urgency
            setTimeout(() => {
                const osc2 = audioContext.createOscillator();
                const gain2 = audioContext.createGain();
                osc2.connect(gain2);
                gain2.connect(audioContext.destination);
                osc2.frequency.value = 1400;
                osc2.type = "square";
                gain2.gain.setValueAtTime(1.0, audioContext.currentTime);
                gain2.gain.exponentialRampToValueAtTime(
                    0.01,
                    audioContext.currentTime + 0.3,
                );
                osc2.start(audioContext.currentTime);
                osc2.stop(audioContext.currentTime + 0.3);
            }, 200);

            setTimeout(() => {
                const osc3 = audioContext.createOscillator();
                const gain3 = audioContext.createGain();
                osc3.connect(gain3);
                gain3.connect(audioContext.destination);
                osc3.frequency.value = 1200;
                osc3.type = "square";
                gain3.gain.setValueAtTime(1.0, audioContext.currentTime);
                gain3.gain.exponentialRampToValueAtTime(
                    0.01,
                    audioContext.currentTime + 0.3,
                );
                osc3.start(audioContext.currentTime);
                osc3.stop(audioContext.currentTime + 0.3);
            }, 400);

            setTimeout(() => {
                const osc4 = audioContext.createOscillator();
                const gain4 = audioContext.createGain();
                osc4.connect(gain4);
                gain4.connect(audioContext.destination);
                osc4.frequency.value = 1400;
                osc4.type = "square";
                gain4.gain.setValueAtTime(1.0, audioContext.currentTime);
                gain4.gain.exponentialRampToValueAtTime(
                    0.01,
                    audioContext.currentTime + 0.3,
                );
                osc4.start(audioContext.currentTime);
                osc4.stop(audioContext.currentTime + 0.3);
            }, 600);
        } catch (e) {
            console.error("Failed to play warning sound:", e);
        }
    }

    private playBackgroundMusic() {
        try {
            const audioContext = new (
                window.AudioContext || (window as any).webkitAudioContext
            )();

            // Create a continuous background melody
            const playNote = (
                frequency: number,
                startTime: number,
                duration: number,
            ) => {
                const oscillator = audioContext.createOscillator();
                const gainNode = audioContext.createGain();

                oscillator.connect(gainNode);
                gainNode.connect(audioContext.destination);

                oscillator.frequency.value = frequency;
                oscillator.type = "sine";

                // Softer background volume
                gainNode.gain.setValueAtTime(
                    0.3,
                    audioContext.currentTime + startTime,
                );
                gainNode.gain.exponentialRampToValueAtTime(
                    0.01,
                    audioContext.currentTime + startTime + duration,
                );

                oscillator.start(audioContext.currentTime + startTime);
                oscillator.stop(
                    audioContext.currentTime + startTime + duration,
                );
            };

            // Play a simple melody pattern that repeats
            const melody = [523.25, 659.25, 783.99, 659.25]; // C, E, G, E notes
            let timeOffset = 0;

            for (let cycle = 0; cycle < 3; cycle++) {
                // Repeat 3 times to cover the 10 seconds of voice alerts
                melody.forEach((freq, index) => {
                    playNote(freq, timeOffset + index * 0.5, 0.4);
                });
                timeOffset += 2; // 2 seconds per cycle
            }
        } catch (e) {
            console.error("Failed to play background music:", e);
        }
    }

    private async triggerComboKeys() {
        // Press ALT+1 through ALT+9 with 400ms interval
        for (let i = 1; i <= 9; i++) {
            await this.input.send({ cast: 400, key: `Alt+${i}` });
        }

        // Press 3, 4, 5 with 400ms interval
        await this.input.send({ cast: 400, key: "3" });
        await this.input.send({ cast: 400, key: "4" });
        await this.input.send({ cast: 400, key: "5" });
    }

    private toggleAll() {
        // Check if any key or timeline is currently active
        let hasActive = false;

        const keyBlocks = <HTMLElement[]>html.getAll(`div[name="input_key"]`);
        keyBlocks.forEach((block) => {
            const id = block.id.replace("input_", "");
            const checkbox = <HTMLInputElement>html.get(`#input_${id}_on`);
            if (checkbox && checkbox.checked) {
                hasActive = true;
            }
        });

        const timelineBlocks = <HTMLElement[]>(
            html.getAll(`div[name="input_timeline"]`)
        );
        timelineBlocks.forEach((block) => {
            const id = block.id.replace("input_timeline_", "");
            const checkbox = <HTMLInputElement>html.get(`#timeline_${id}_on`);
            if (checkbox && checkbox.checked) {
                hasActive = true;
            }
        });

        // Note: We don't check follow checkbox or buff warning checkbox here as they're independent

        // If any is active, turn all off; otherwise turn all on
        const newState = !hasActive;

        // Toggle all individual keys
        keyBlocks.forEach((block) => {
            const id = block.id.replace("input_", "");
            const checkbox = <HTMLInputElement>html.get(`#input_${id}_on`);
            if (checkbox && checkbox.checked !== newState) {
                checkbox.checked = newState;
                checkbox.dispatchEvent(new Event("change"));
            }
        });

        // Toggle all timelines
        timelineBlocks.forEach((block) => {
            const id = block.id.replace("input_timeline_", "");
            const checkbox = <HTMLInputElement>html.get(`#timeline_${id}_on`);
            if (checkbox && checkbox.checked !== newState) {
                checkbox.checked = newState;
                checkbox.dispatchEvent(new Event("change"));
            }
        });

        // Don't toggle follow 'z by default' or buff warning - they are independent settings

        // Update maximize button color
        this.updateMaximizeButtonColor();
    }

    private minimizeUI() {
        const mainContent = <HTMLElement>html.get(`#cheats_main_content`);
        const minimized = <HTMLElement>html.get(`#cheats_minimized`);

        mainContent.style.display = "none";
        minimized.style.display = "flex";
    }

    private maximizeUI() {
        const mainContent = <HTMLElement>html.get(`#cheats_main_content`);
        const minimized = <HTMLElement>html.get(`#cheats_minimized`);

        mainContent.style.display = "flex";
        minimized.style.display = "none";
    }

    private isAppActive(): boolean {
        const keyBlocks = <HTMLElement[]>html.getAll(`div[name="input_key"]`);
        for (const block of keyBlocks) {
            const id = block.id.replace("input_", "");
            const checkbox = <HTMLInputElement>html.get(`#input_${id}_on`);
            if (checkbox && checkbox.checked) {
                return true;
            }
        }

        const timelineBlocks = <HTMLElement[]>(
            html.getAll(`div[name="input_timeline"]`)
        );
        for (const block of timelineBlocks) {
            const id = block.id.replace("input_timeline_", "");
            const checkbox = <HTMLInputElement>html.get(`#timeline_${id}_on`);
            if (checkbox && checkbox.checked) {
                return true;
            }
        }

        const follow = <HTMLInputElement>html.get(`#input_follow`);
        if (follow && follow.checked) {
            return true;
        }

        return false;
    }

    // Check if all user-configured keys/timelines are ON (excludes follow, buff warning)
    private areAllUserKeysActive(): boolean {
        const keyBlocks = <HTMLElement[]>html.getAll(`div[name="input_key"]`);
        const timelineBlocks = <HTMLElement[]>(
            html.getAll(`div[name="input_timeline"]`)
        );

        // If no keys or timelines are configured, return false
        if (keyBlocks.length === 0 && timelineBlocks.length === 0) {
            return false;
        }

        // Check all individual keys
        for (const block of keyBlocks) {
            const id = block.id.replace("input_", "");
            const checkbox = <HTMLInputElement>html.get(`#input_${id}_on`);
            if (checkbox && !checkbox.checked) {
                return false;
            }
        }

        // Check all timelines
        for (const block of timelineBlocks) {
            const id = block.id.replace("input_timeline_", "");
            const checkbox = <HTMLInputElement>html.get(`#timeline_${id}_on`);
            if (checkbox && !checkbox.checked) {
                return false;
            }
        }

        return true;
    }

    private updateMaximizeButtonColor() {
        const maximizeButton = <HTMLElement>html.get(`#cheats_maximize`);
        const minimizeButton = <HTMLElement>html.get(`#cheats_minimize`);

        // Check if all user-configured keys are active (excludes follow, buff warning)
        const allUserKeysActive = this.areAllUserKeysActive();

        // Update maximize button color based on state
        if (maximizeButton) {
            if (allUserKeysActive) {
                maximizeButton.style.backgroundColor = "#28a745";
                maximizeButton.style.borderColor = "#28a745";
            } else {
                maximizeButton.style.backgroundColor = "red";
                maximizeButton.style.borderColor = "red";
            }
            maximizeButton.style.filter = "blur(0.5px)";
            maximizeButton.style.opacity = "0.5";
        }

        // Update minimize button color based on state
        if (minimizeButton) {
            if (allUserKeysActive) {
                minimizeButton.style.backgroundColor = "#28a745";
                minimizeButton.style.borderColor = "#28a745";
            } else {
                minimizeButton.style.backgroundColor = "red";
                minimizeButton.style.borderColor = "red";
            }
            minimizeButton.style.filter = "blur(0.5px)";
            minimizeButton.style.opacity = "0.5";
        }
    }

    private updateConfigList() {
        const select = <HTMLSelectElement>html.get(`#cheats_config_select`);
        const savedConfigs = localStorage.getItem("flyff_bot_configs");
        const configs = savedConfigs ? JSON.parse(savedConfigs) : {};

        select.innerHTML = '<option value="">Config</option>';
        Object.keys(configs).forEach((name) => {
            const option = document.createElement("option");
            option.value = name;
            option.textContent = name;
            select.appendChild(option);
        });
    }

    private saveSettings() {
        const configNameInput = <HTMLInputElement>(
            html.get(`#cheats_config_name`)
        );
        const configName = configNameInput.value.trim();

        if (!configName) {
            alert("Please enter a configuration name!");
            return;
        }

        const settings: any = {
            follow:
                (<HTMLInputElement>html.get(`#input_follow`))?.checked || false,
            keys: [],
            timelines: [],
            buffs: this.getBuffsConfig(),
            mentalist: this.getMentalistConfig(),
            timerPositionX: this.timerPositionX,
            timerPositionY: this.timerPositionY,
        };

        // Save individual keys
        const keyBlocks = <HTMLElement[]>html.getAll(`div[name="input_key"]`);
        keyBlocks.forEach((block) => {
            const id = block.id.replace("input_", "");
            const isOn =
                (<HTMLInputElement>html.get(`#input_${id}_on`))?.checked ||
                false;
            const time =
                (<HTMLInputElement>html.get(`#input_${id}_time`))?.value || "";
            const cast =
                (<HTMLInputElement>html.get(`#input_${id}_cast`))?.value || "";
            const key =
                (<HTMLInputElement>html.get(`#input_${id}_key`))?.value || "";

            settings.keys.push({ id, isOn, time, cast, key });
        });

        // Save timelines
        const timelineBlocks = <HTMLElement[]>(
            html.getAll(`div[name="input_timeline"]`)
        );
        timelineBlocks.forEach((block) => {
            const id = block.id.replace("input_timeline_", "");
            const isOn =
                (<HTMLInputElement>html.get(`#timeline_${id}_on`))?.checked ||
                false;
            const time =
                (<HTMLInputElement>html.get(`#timeline_${id}_time`))?.value ||
                "";

            const timelineKeys: any[] = [];
            const keyElements = <HTMLElement[]>(
                html.getAll(`div[name="input_timeline_${id}_timer"]`)
            );
            keyElements.forEach((keyBlock) => {
                const keyId = keyBlock.id;
                const key = (<HTMLInputElement>(
                    keyBlock.querySelector(`input[name="key"]`)
                ))?.value;
                const cast = (<HTMLInputElement>(
                    keyBlock.querySelector(`input[name="cast"]`)
                ))?.value;
                const x = (<HTMLInputElement>(
                    keyBlock.querySelector(`input[name="x"]`)
                ))?.value;
                const y = (<HTMLInputElement>(
                    keyBlock.querySelector(`input[name="y"]`)
                ))?.value;

                if (key !== undefined && cast !== undefined) {
                    timelineKeys.push({ type: "key", key, cast });
                } else if (x !== undefined && y !== undefined) {
                    timelineKeys.push({ type: "click", x, y });
                }
            });

            settings.timelines.push({ id, isOn, time, keys: timelineKeys });
        });

        const savedConfigs = localStorage.getItem("flyff_bot_configs");
        const configs = savedConfigs ? JSON.parse(savedConfigs) : {};
        configs[configName] = settings;

        localStorage.setItem("flyff_bot_configs", JSON.stringify(configs));
        configNameInput.value = "";
        this.updateConfigList();
        alert(`Configuration "${configName}" saved successfully!`);
    }

    private deleteSettings() {
        const select = <HTMLSelectElement>html.get(`#cheats_config_select`);
        const configName = select.value;

        if (!configName) {
            alert("Please select a configuration to delete!");
            return;
        }

        if (!confirm(`Are you sure you want to delete "${configName}"?`)) {
            return;
        }

        const savedConfigs = localStorage.getItem("flyff_bot_configs");
        const configs = savedConfigs ? JSON.parse(savedConfigs) : {};
        delete configs[configName];

        localStorage.setItem("flyff_bot_configs", JSON.stringify(configs));
        this.updateConfigList();
        alert(`Configuration "${configName}" deleted successfully!`);
    }

    private loadSettings() {
        const select = <HTMLSelectElement>html.get(`#cheats_config_select`);
        const configName = select.value;

        if (!configName) {
            alert("Please select a configuration to load!");
            return;
        }

        const savedConfigs = localStorage.getItem("flyff_bot_configs");
        if (!savedConfigs) {
            alert("No saved configurations found!");
            return;
        }

        const configs = JSON.parse(savedConfigs);
        const settings = configs[configName];

        if (!settings) {
            alert(`Configuration "${configName}" not found!`);
            return;
        }

        // Store the current loaded config name
        this.currentLoadedConfig = configName;

        // Restore timer position
        if (settings.timerPositionX !== undefined) {
            this.timerPositionX = settings.timerPositionX;
            const xInput = <HTMLInputElement>html.get(`#timer_position_x`);
            if (xInput) xInput.value = this.timerPositionX.toString();
        }
        if (settings.timerPositionY !== undefined) {
            this.timerPositionY = settings.timerPositionY;
            const yInput = <HTMLInputElement>html.get(`#timer_position_y`);
            if (yInput) yInput.value = this.timerPositionY.toString();
        }

        // Clear existing elements
        const keyBlocks = <HTMLElement[]>html.getAll(`div[name="input_key"]`);
        keyBlocks.forEach((block) => block.remove());

        const timelineBlocks = <HTMLElement[]>(
            html.getAll(`div[name="input_timeline"]`)
        );
        timelineBlocks.forEach((block) => block.remove());

        // Restore follow checkbox
        const follow = <HTMLInputElement>html.get(`#input_follow`);
        if (follow) {
            follow.checked = settings.follow || false;
            follow.dispatchEvent(new Event("change"));
        }

        // Restore individual keys
        settings.keys?.forEach((keyData: any) => {
            this.createKey();
            const currentId = this.key_counter - 1;

            setTimeout(() => {
                const timeInput = <HTMLInputElement>(
                    html.get(`#input_${currentId}_time`)
                );
                const castInput = <HTMLInputElement>(
                    html.get(`#input_${currentId}_cast`)
                );
                const keyInput = <HTMLInputElement>(
                    html.get(`#input_${currentId}_key`)
                );
                const onInput = <HTMLInputElement>(
                    html.get(`#input_${currentId}_on`)
                );

                if (timeInput) timeInput.value = keyData.time;
                if (castInput) castInput.value = keyData.cast;
                if (keyInput) keyInput.value = keyData.key;
                if (onInput && keyData.isOn) {
                    onInput.checked = true;
                    onInput.dispatchEvent(new Event("change"));
                }
            }, 10);
        });

        // Restore timelines
        settings.timelines?.forEach((timelineData: any) => {
            this.createTimer();
            const currentTimelineId = this.timer_counter - 1;

            setTimeout(() => {
                const timeInput = <HTMLInputElement>(
                    html.get(`#timeline_${currentTimelineId}_time`)
                );
                if (timeInput) timeInput.value = timelineData.time;

                // Restore timeline keys
                timelineData.keys?.forEach((keyData: any) => {
                    if (keyData.type === "key") {
                        this.createTimerKey(currentTimelineId);
                        const keyCounter =
                            this.timer_key_counter.get(currentTimelineId) - 1;

                        setTimeout(() => {
                            const castInput = <HTMLInputElement>(
                                html.get(
                                    `#input_timeline_${currentTimelineId}_timer_${keyCounter}_cast`,
                                )
                            );
                            const keyInput = <HTMLInputElement>(
                                html.get(
                                    `#input_timeline_${currentTimelineId}_timer_${keyCounter}_key`,
                                )
                            );

                            if (castInput) castInput.value = keyData.cast;
                            if (keyInput) keyInput.value = keyData.key;
                        }, 10);
                    } else if (keyData.type === "click") {
                        this.createClickKey(currentTimelineId);
                        const keyCounter =
                            this.timer_key_counter.get(currentTimelineId) - 1;

                        setTimeout(() => {
                            const xInput = <HTMLInputElement>(
                                html.get(
                                    `#input_timeline_${currentTimelineId}_timer_${keyCounter}_x`,
                                )
                            );
                            const yInput = <HTMLInputElement>(
                                html.get(
                                    `#input_timeline_${currentTimelineId}_timer_${keyCounter}_y`,
                                )
                            );

                            if (xInput) xInput.value = keyData.x;
                            if (yInput) yInput.value = keyData.y;
                        }, 10);
                    }
                });

                // Set timeline on/off state
                const onInput = <HTMLInputElement>(
                    html.get(`#timeline_${currentTimelineId}_on`)
                );
                if (onInput && timelineData.isOn) {
                    setTimeout(() => {
                        onInput.checked = true;
                        onInput.dispatchEvent(new Event("change"));
                    }, 50);
                }
            }, 10);
        });

        // Restore buffs
        if (settings.buffs) {
            Object.keys(settings.buffs).forEach((key) => {
                // Handle special cases with underscores in HTML IDs
                let htmlId = `#buff_${key}`;
                if (key === "activationKey") {
                    htmlId = "#buff_activation_key";
                } else if (key === "warningTime") {
                    htmlId = "#buff_warning_time";
                }

                const input = <HTMLInputElement>html.get(htmlId);
                if (input) {
                    input.value = settings.buffs[key] || "";
                }
            });
            // Save to localStorage as well
            localStorage.setItem(
                "flyff_bot_buffs",
                JSON.stringify(settings.buffs),
            );
        }

        // Restore mentalist settings
        if (settings.mentalist) {
            const mentalistConfig = {
                ...DEFAULT_MENTALIST_CONFIG,
                ...settings.mentalist,
            };

            Object.keys(mentalistConfig).forEach((key) => {
                let htmlId = `#mentalist_${key}`;
                if (key === "activationKey") {
                    htmlId = "#mentalist_activation_key";
                }

                const input = <HTMLInputElement>html.get(htmlId);
                if (input) {
                    input.value = mentalistConfig[key] || "";
                }
            });

            localStorage.setItem(
                "flyff_bot_mentalist",
                JSON.stringify(mentalistConfig),
            );
        }

        alert(`Configuration "${configName}" loaded successfully!`);
    }

    private startBuffWarning() {
        // Clear any existing warning
        this.clearBuffWarning();

        // Get the warning time from buff configuration
        const config = this.getBuffsConfig();
        const warningTime = parseInt(config.warningTime || "940000");

        // Start the countdown
        this.buffWarningTimeout = window.setTimeout(() => {
            this.showBuffWarning();
        }, warningTime);
    }

    private clearBuffWarning() {
        if (this.buffWarningTimeout !== -1) {
            clearTimeout(this.buffWarningTimeout);
            this.buffWarningTimeout = -1;
        }

        if (this.buffWarningBlinkInterval !== -1) {
            clearInterval(this.buffWarningBlinkInterval);
            this.buffWarningBlinkInterval = -1;
        }

        if (this.buffWarningSoundInterval !== -1) {
            clearInterval(this.buffWarningSoundInterval);
            this.buffWarningSoundInterval = -1;
        }

        // Clear the canvas
        if (this.ctx2D) {
            this.ctx2D.clearRect(
                0,
                0,
                this.canvas2D.width,
                this.canvas2D.height,
            );
        }
    }

    private showBuffWarning() {
        if (!this.ctx2D) return;

        const centerX = this.canvas2D.width / 2;
        const centerY = this.canvas2D.height / 2;

        let isVisible = true;

        // Play aggressive alarm sound
        this.playAggressiveAlarm();

        // Blink effect
        this.buffWarningBlinkInterval = window.setInterval(() => {
            this.ctx2D.clearRect(
                0,
                0,
                this.canvas2D.width,
                this.canvas2D.height,
            );

            if (isVisible) {
                // Draw semi-transparent red background
                this.ctx2D.fillStyle = "rgba(255, 0, 0, 0.3)";
                this.ctx2D.fillRect(
                    0,
                    0,
                    this.canvas2D.width,
                    this.canvas2D.height,
                );

                // Draw text
                this.ctx2D.font = "bold 72px Arial";
                this.ctx2D.fillStyle = "white";
                this.ctx2D.strokeStyle = "red";
                this.ctx2D.lineWidth = 4;
                this.ctx2D.textAlign = "center";
                this.ctx2D.textBaseline = "middle";

                const text = "Buff is running out";
                this.ctx2D.strokeText(text, centerX, centerY);
                this.ctx2D.fillText(text, centerX, centerY);
            }

            isVisible = !isVisible;
        }, 500); // Blink every 500ms
    }

    private playAggressiveAlarm() {
        // Create an aggressive alarm sound using Web Audio API
        const audioContext = new (
            window.AudioContext || (window as any).webkitAudioContext
        )();

        const playBeep = () => {
            // High frequency oscillator (siren-like)
            const oscillator1 = audioContext.createOscillator();
            const gainNode1 = audioContext.createGain();

            oscillator1.connect(gainNode1);
            gainNode1.connect(audioContext.destination);

            // Aggressive sawtooth wave for harsh sound
            oscillator1.type = "sawtooth";
            oscillator1.frequency.setValueAtTime(800, audioContext.currentTime);
            oscillator1.frequency.exponentialRampToValueAtTime(
                1200,
                audioContext.currentTime + 0.3,
            );

            gainNode1.gain.setValueAtTime(0.3, audioContext.currentTime);
            gainNode1.gain.exponentialRampToValueAtTime(
                0.01,
                audioContext.currentTime + 0.3,
            );

            oscillator1.start(audioContext.currentTime);
            oscillator1.stop(audioContext.currentTime + 0.3);

            // Second oscillator for more aggressive sound
            const oscillator2 = audioContext.createOscillator();
            const gainNode2 = audioContext.createGain();

            oscillator2.connect(gainNode2);
            gainNode2.connect(audioContext.destination);

            oscillator2.type = "square";
            oscillator2.frequency.setValueAtTime(400, audioContext.currentTime);
            oscillator2.frequency.exponentialRampToValueAtTime(
                600,
                audioContext.currentTime + 0.3,
            );

            gainNode2.gain.setValueAtTime(0.2, audioContext.currentTime);
            gainNode2.gain.exponentialRampToValueAtTime(
                0.01,
                audioContext.currentTime + 0.3,
            );

            oscillator2.start(audioContext.currentTime);
            oscillator2.stop(audioContext.currentTime + 0.3);
        };

        // Play immediately
        playBeep();

        // Then keep playing every 400ms
        this.buffWarningSoundInterval = window.setInterval(() => {
            playBeep();
        }, 400);
    }

    private create2DCanvas() {
        const width = window.innerWidth;
        const height = window.innerHeight;

        const canvas = document.createElement("canvas");
        document.body.append(canvas);

        canvas.setAttribute("id", "canvas2D");
        canvas.setAttribute("width", String(width));
        canvas.setAttribute("height", String(height));

        canvas.style.setProperty("pointer-events", "none");
        canvas.style.setProperty("width", "100%");
        canvas.style.setProperty("height", "100%");
        canvas.style.setProperty("position", "absolute");
        canvas.style.setProperty("opacity", "0.2");

        window.addEventListener("resize", () => {
            const width = window.innerWidth;
            const height = window.innerHeight;
            canvas.setAttribute("width", String(width));
            canvas.setAttribute("height", String(height));
        });

        this.canvas2D = canvas;
        this.ctx2D = canvas.getContext("2d")!;
    }

    private async loadMonsterTemplate() {
        try {
            // Load the Captain Samoset monster image
            let imagePath: string;

            try {
                // Try Chrome API first
                imagePath = chrome?.runtime?.getURL(
                    "assets/Captain Samoset.png",
                );
            } catch {
                // Fallback to Firefox API
                imagePath = browser?.runtime?.getURL(
                    "assets/Captain Samoset.png",
                );
            }

            await this.monsterDetection.loadTemplate(imagePath);
            console.log("Monster template loaded successfully");
        } catch (error) {
            console.error("Failed to load monster template:", error);
        }
    }

    private async detectAndClickMonster() {
        try {
            console.log("=== Monster Detection Started ===");

            // Get the game canvas
            const gameCanvas = document.querySelector(
                "canvas",
            ) as HTMLCanvasElement;
            if (!gameCanvas) {
                console.error("❌ Game canvas not found");
                return;
            }
            console.log(
                `✓ Game canvas found: ${gameCanvas.width}x${gameCanvas.height}`,
            );

            // Check if template is loaded
            if (!this.monsterDetection.isTemplateLoaded()) {
                console.error("❌ Template image not loaded");
                return;
            }
            console.log("✓ Template image loaded");

            // Detect monster in canvas
            console.log("🔍 Scanning for monster...");
            const result = this.monsterDetection.detectInCanvas(
                gameCanvas,
                0.7,
            ); // 70% confidence threshold

            if (result.found) {
                console.log(
                    `✓ Monster FOUND at (${result.x}, ${result.y}) with confidence: ${result.confidence.toFixed(2)}`,
                );

                // Click on the monster
                console.log("🖱️ Clicking monster...");
                await this.input.mouseClickEmmit(result.x, result.y);
            } else {
                console.log(
                    `❌ Monster NOT found. Best match confidence: ${result.confidence.toFixed(2)}`,
                );
            }

            console.log("=== Detection Complete ===\n");
        } catch (error) {
            console.error("❌ Error in monster detection:", error);
        }
    }
}

new App();
