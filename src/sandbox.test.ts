import { describe, expect, it } from "vitest";
import {
    type RunOptions,
    type RunOutput,
    type RunProcess,
    runInSandbox,
} from "./sandbox.js";

type Call = { file: string; args: string[]; options: RunOptions };

const CONTAINER = "agent-harness-sandbox";

/**
 * This stands in for execFile. The one place our code meets the outside world
 * @returns { run, calls }
 */
function fakeRun(output: Partial<RunOutput> = {}): {
    run: RunProcess;
    calls: Call[];
} {
    const calls: Call[] = [];
    const run: RunProcess = async (
        file: string,
        args: string[],
        options: RunOptions,
    ) => {
        calls.push({ file, args, options });
        return { stdout: "", stderr: "", exitCode: 0, ...output };
    };
    return { run, calls };
}

describe("runInSandbox", () => {
    it("passes the command to docker exec as one untouched argument", async () => {
        const { run, calls } = fakeRun();
        const command = 'echo "hi" && ls; $(whoami) `id` & dir';

        await runInSandbox(command, {
            container: CONTAINER,
            timeoutMs: 30_000,
            run,
        });

        const call = calls[0];
        expect(calls).toHaveLength(1);
        expect(call?.file).toBe("docker");
        expect(call?.args.slice(0, 2)).toEqual(["exec", CONTAINER]);
        expect(call?.args.at(-1)).toBe(command);

        expect(call?.args.filter((arg) => arg.includes("whoami"))).toEqual([
            command,
        ]);
    });

    it("wraps the command in timeout so it is stopped inside the container", async () => {
        const { run, calls } = fakeRun();

        const command = "sleep 1000";

        await runInSandbox(command, {
            container: CONTAINER,
            timeoutMs: 30_000,
            run,
        });

        expect(calls[0]?.args).toEqual([
            "exec",
            CONTAINER,
            "timeout",
            "-k",
            "5",
            "30",
            "bash",
            "-c",
            command,
        ]);
    });

    it("gives the host a longer timeout than the container, so the container's fires first", async () => {
        const { run, calls } = fakeRun();

        const command = "sleep 1000";

        await runInSandbox(command, {
            container: CONTAINER,
            timeoutMs: 30_000,
            run,
        });

        // container worst case: 30s timeout + 5s kill grace = 35s
        expect(calls[0]?.options.timeout).toBeGreaterThan(35_000);
    });

    it("returns the exit code and output of a command that ran", async () => {
        const { run } = fakeRun({ stdout: "out", stderr: "err", exitCode: 2 });

        const command = "ls missing";

        const result = await runInSandbox(command, {
            container: CONTAINER,
            timeoutMs: 30_000,
            run,
        });

        expect(result).toEqual({
            ok: true,
            exitCode: 2,
            stdout: "out",
            stderr: "err",
        });
    });

    it("reports exit code 124 as a timeout, not as a normal result", async () => {
        const { run } = fakeRun({ exitCode: 124 });

        const command = "sleep 1000";

        const result = await runInSandbox(command, {
            container: CONTAINER,
            timeoutMs: 30_000,
            run,
        });

        expect(result).toMatchObject({
            ok: false,
            error: expect.stringContaining("timed out"),
        });
    });

    it("returns an error instead of throwing when docker can't be launched", async () => {
        const launchFailure = Object.assign(new Error("spawn docker ENOENT"), {
            code: "ENOENT",
        });
        const { run, calls } = fakeRun(launchFailure);

        const result = await runInSandbox("ls", {
            container: CONTAINER,
            timeoutMs: 30_000,
            run,
        });

        expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    });
});
