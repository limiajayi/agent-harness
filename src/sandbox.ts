export type RunOutput = {
    stdout: string;
    stderr: string;
    exitCode: number;
};
export type SandboxResult =
    | ({ ok: true } & RunOutput)
    | { ok: false; error: string };

export type RunOptions = {
    timeout: number;
};

export type RunProcess = (
    file: string,
    args: string[],
    options: RunOptions,
) => Promise<RunOutput>;

export type SandboxOptions = {
    container: string;
    timeoutMs: number;
    run: RunProcess;
};

const KILL_GRACE_MS = 5_000;
const HOST_MARGIN_MS = 5_000;

export async function runInSandbox(
    command: string,
    options: SandboxOptions,
): Promise<SandboxResult> {
    try {
        const output = await options.run(
            "docker",
            [
                "exec",
                options.container,
                "timeout",
                "-k",
                (KILL_GRACE_MS / 1_000).toString(),
                (options.timeoutMs / 1_000).toString(),
                "bash",
                "-c",
                command,
            ],
            { timeout: options.timeoutMs + KILL_GRACE_MS + HOST_MARGIN_MS },
        );
        if (output.exitCode === 124) {
            return {
                ok: false,
                error: "Command timed out",
            };
        }

        return {
            ...output,
            ok: true,
        };
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
            ok: false,
            error: message,
        };
    }
}
