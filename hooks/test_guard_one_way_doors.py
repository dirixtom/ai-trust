"""Run: python3 -m unittest discover -s hooks -p 'test_*.py'"""
import json
import os
import subprocess
import sys
import tempfile
import unittest

HOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "guard_one_way_doors.py")

DOORS = {"doors": [
    {"name": "Send email", "tool": "mcp__.*__(outlook_send_mail|slack_send_message)",
     "instead": "Save a draft."},
    {"name": "Destroy infrastructure", "tool": "Bash",
     "match": r"\b(tofu|terraform)\s+destroy\b"},
    {"name": "Apply infrastructure", "tool": "Bash",
     "match": r"\b(tofu|terraform)\s+apply\b", "action": "ask"},
    {"name": "Anything with destroy", "tool": "Bash", "match": "destroy", "action": "ask"},
    {"name": "Activate campaign", "tool": "mcp__.*__setAutomationStatus",
     "match": '"status": "active"'},
]}

# Fields each host adds to the PreToolUse payload, beyond tool_name, tool_input and cwd.
HOST_FIELDS = {
    "claude": {"session_id": "s", "transcript_path": "/t", "permission_mode": "default"},
    "codex": {"session_id": "s", "turn_id": "turn-1", "model": "m", "transcript_path": None,
              "permission_mode": "default", "tool_use_id": "u"},
    "copilot": {"session_id": "s", "timestamp": "2026-12-10T10:00:00Z"},
    # What the OpenCode plugin, opencode/ai-trust.js, sends.
    "opencode": {"session_id": "s", "host": "opencode"},
    # What the Pi extension, pi/ai-trust.js, sends.
    "pi": {"host": "pi"},
}


class GuardTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.project = os.path.join(self.tmp.name, "project")
        self.home = os.path.join(self.tmp.name, "home")
        os.makedirs(os.path.join(self.project, ".claude"))
        os.makedirs(os.path.join(self.home, ".claude"))

    def tearDown(self):
        self.tmp.cleanup()

    def register(self, content, where=None, folder=".claude"):
        os.makedirs(os.path.join(where or self.project, folder), exist_ok=True)
        path = os.path.join(where or self.project, folder, "one-way-doors.json")
        with open(path, "w") as f:
            f.write(content if isinstance(content, str) else json.dumps(content))

    def call(self, tool, tool_input, host="claude", cwd=None, project_env=True, extra=None):
        env = dict(os.environ, HOME=self.home)
        env.pop("CLAUDE_PROJECT_DIR", None)
        if project_env:
            env["CLAUDE_PROJECT_DIR"] = self.project
        event = dict(HOST_FIELDS[host], hook_event_name="PreToolUse", tool_name=tool,
                     tool_input=tool_input, cwd=cwd or self.project, **(extra or {}))
        return subprocess.run([sys.executable, HOOK], input=json.dumps(event),
                              capture_output=True, text=True, env=env)

    def run_hook(self, tool, tool_input, **kwargs):
        """Return (decision, reason) the way the host would read them."""
        proc = self.call(tool, tool_input, **kwargs)
        if proc.returncode == 2:
            self.assertTrue(proc.stderr.strip(), "exit 2 needs a reason on stderr")
            return "deny", proc.stderr
        self.assertEqual(proc.returncode, 0, proc.stderr)
        if not proc.stdout:
            return None, ""
        out = json.loads(proc.stdout)
        if kwargs.get("host") == "copilot":
            return out["permissionDecision"], out["permissionDecisionReason"]
        out = out["hookSpecificOutput"]
        self.assertEqual(out["hookEventName"], "PreToolUse")
        return out["permissionDecision"], out["permissionDecisionReason"]

    def test_silent_without_a_register_on_every_host(self):
        for host in HOST_FIELDS:
            proc = self.call("Bash", {"command": "tofu destroy"}, host=host)
            self.assertEqual((proc.returncode, proc.stdout, proc.stderr), (0, "", ""), host)

    def test_denies_a_matching_mcp_tool_and_names_the_alternative(self):
        self.register(DOORS)
        decision, reason = self.run_hook("mcp__abc__outlook_send_mail", {"to": "x"})
        self.assertEqual(decision, "deny")
        self.assertIn("Send email", reason)
        self.assertIn("Save a draft.", reason)

    def test_deny_exits_2_with_json_and_stderr_on_every_host(self):
        self.register(DOORS)
        for host in HOST_FIELDS:
            proc = self.call("Bash", {"command": "terraform destroy"}, host=host)
            self.assertEqual(proc.returncode, 2, host)
            self.assertIn("Destroy infrastructure", proc.stderr, host)
            out = json.loads(proc.stdout)
            self.assertEqual(out["permissionDecision"], "deny", host)
            self.assertIn("Destroy infrastructure", out["permissionDecisionReason"], host)

    def test_tool_pattern_must_match_the_whole_name(self):
        self.register(DOORS)
        self.assertEqual(self.run_hook("mcp__abc__outlook_send_mail_draft", {}), (None, ""))

    def test_bash_door_matches_on_the_command(self):
        self.register(DOORS)
        decision, _ = self.run_hook("Bash", {"command": "cd infra && tofu apply -auto-approve"})
        self.assertEqual(decision, "ask")
        self.assertEqual(self.run_hook("Bash", {"command": "tofu plan"}), (None, ""))

    def test_ask_uses_the_top_level_shape_on_copilot(self):
        self.register(DOORS)
        decision, reason = self.run_hook("Bash", {"command": "tofu apply"}, host="copilot")
        self.assertEqual(decision, "ask")
        self.assertIn("Apply infrastructure", reason)

    def test_ask_becomes_deny_on_codex_which_cannot_ask(self):
        self.register(DOORS)
        decision, reason = self.run_hook("Bash", {"command": "tofu apply"}, host="codex")
        self.assertEqual(decision, "deny")
        self.assertIn("Apply infrastructure", reason)
        self.assertIn("tell the user the exact step", reason)

    def test_ask_keeps_the_claude_shape_on_pi_which_asks_itself(self):
        self.register(DOORS)
        decision, reason = self.run_hook("Bash", {"command": "tofu apply"}, host="pi")
        self.assertEqual(decision, "ask")
        self.assertIn("Apply infrastructure", reason)

    def test_ask_becomes_deny_on_opencode_which_cannot_ask(self):
        self.register(DOORS)
        decision, reason = self.run_hook("Bash", {"command": "tofu apply"}, host="opencode")
        self.assertEqual(decision, "deny")
        self.assertIn("Apply infrastructure", reason)
        self.assertIn("tell the user the exact step", reason)

    def test_a_door_matches_any_of_the_tool_names_sent(self):
        # OpenCode names an MCP tool <server>_<tool>; the plugin also sends each mcp__ split.
        self.register(DOORS)
        names = ["abc_outlook_send_mail", "mcp__abc__outlook_send_mail", "mcp__abc_outlook__send_mail"]
        decision, reason = self.run_hook("abc_outlook_send_mail", {"to": "x"}, host="opencode",
                                         extra={"tool_names": names})
        self.assertEqual(decision, "deny")
        self.assertIn("Send email", reason)

    def test_tool_names_still_need_a_whole_name_match(self):
        self.register(DOORS)
        names = ["abc_outlook_send_mail_draft", "mcp__abc__outlook_send_mail_draft"]
        self.assertEqual(self.run_hook("abc_outlook_send_mail_draft", {}, host="opencode",
                                       extra={"tool_names": names}), (None, ""))

    def test_malformed_input_does_not_crash_the_hook(self):
        # A crash denies on Copilot and errors on Claude Code: odd input must pass quietly.
        self.register(DOORS)
        for tool_input in ({"command": None}, {"command": ["ls"]}, "ls", None):
            for host in HOST_FIELDS:
                decision, _ = self.run_hook("Bash", tool_input, host=host)
                self.assertIsNone(decision, (tool_input, host))

    def test_deny_wins_over_ask(self):
        self.register(DOORS)
        decision, reason = self.run_hook("Bash", {"command": "terraform destroy"})
        self.assertEqual(decision, "deny")
        self.assertIn("Destroy infrastructure", reason)

    def test_match_on_non_bash_tool_reads_the_input(self):
        self.register(DOORS)
        tool = "mcp__phave__setAutomationStatus"
        self.assertEqual(self.run_hook(tool, {"id": 1, "status": "active"})[0], "deny")
        self.assertEqual(self.run_hook(tool, {"id": 1, "status": "paused"}), (None, ""))

    def test_user_level_register_applies_to_every_project(self):
        self.register(DOORS, where=self.home)
        self.assertEqual(self.run_hook("Bash", {"command": "tofu destroy"})[0], "deny")

    def test_agents_folder_holds_a_register_too(self):
        self.register(DOORS, folder=".agents")
        self.assertEqual(self.run_hook("Bash", {"command": "tofu destroy"})[0], "deny")
        self.register(DOORS, where=self.home, folder=".agents")
        os.remove(os.path.join(self.project, ".agents", "one-way-doors.json"))
        self.assertEqual(self.run_hook("Bash", {"command": "tofu destroy"})[0], "deny")

    def test_finds_the_project_register_from_a_subfolder_without_a_project_variable(self):
        self.register(DOORS)
        sub = os.path.join(self.project, "infra", "prod")
        os.makedirs(sub)
        for host in HOST_FIELDS:
            decision, _ = self.run_hook("Bash", {"command": "tofu destroy"}, host=host,
                                        cwd=sub, project_env=False)
            self.assertEqual(decision, "deny", host)

    def test_walk_up_stops_at_the_repository_root(self):
        self.register(DOORS)
        repo = os.path.join(self.project, "vendor", "lib")
        os.makedirs(os.path.join(repo, ".git"))
        sub = os.path.join(repo, "src")
        os.makedirs(sub)
        self.assertEqual(self.run_hook("Bash", {"command": "tofu destroy"}, host="codex",
                                       cwd=sub, project_env=False), (None, ""))

    def test_monorepo_loads_the_root_register_beside_a_subfolder_one(self):
        os.makedirs(os.path.join(self.project, ".git"))
        self.register({"doors": [DOORS["doors"][1]]})
        web = os.path.join(self.project, "packages", "web")
        self.register({"doors": [DOORS["doors"][0]]}, where=web, folder=".agents")
        decision, _ = self.run_hook("Bash", {"command": "tofu destroy"}, host="codex",
                                    cwd=web, project_env=False)
        self.assertEqual(decision, "deny")
        decision, _ = self.run_hook("mcp__abc__outlook_send_mail", {}, host="codex",
                                    cwd=web, project_env=False)
        self.assertEqual(decision, "deny")

    def test_project_variable_also_loads_registers_between_cwd_and_it(self):
        self.register({"doors": [DOORS["doors"][1]]})
        web = os.path.join(self.project, "packages", "web")
        self.register({"doors": [DOORS["doors"][0]]}, where=web, folder=".agents")
        self.assertEqual(self.run_hook("Bash", {"command": "tofu destroy"}, cwd=web)[0], "deny")
        self.assertEqual(self.run_hook("mcp__abc__outlook_send_mail", {}, cwd=web)[0], "deny")
        # From outside the project, the project's registers and the working folder's both count.
        outside = os.path.join(self.tmp.name, "elsewhere")
        self.register({"doors": [DOORS["doors"][0]]}, where=outside)
        self.assertEqual(self.run_hook("Bash", {"command": "tofu destroy"}, cwd=outside)[0], "deny")
        self.assertEqual(self.run_hook("mcp__abc__outlook_send_mail", {}, cwd=outside)[0], "deny")

    def test_project_variable_in_a_subfolder_still_loads_the_repository_root_register(self):
        # Claude Code started in a subfolder sets CLAUDE_PROJECT_DIR to that subfolder.
        os.makedirs(os.path.join(self.project, ".git"))
        self.register({"doors": [DOORS["doors"][1]]})
        deep = os.path.join(self.project, "sub", "deep")
        os.makedirs(deep)
        env = dict(os.environ, HOME=self.home, CLAUDE_PROJECT_DIR=deep)
        event = dict(HOST_FIELDS["claude"], hook_event_name="PreToolUse", tool_name="Bash",
                     tool_input={"command": "tofu destroy"}, cwd=deep)
        proc = subprocess.run([sys.executable, HOOK], input=json.dumps(event),
                              capture_output=True, text=True, env=env)
        self.assertEqual(proc.returncode, 2, proc.stderr)
        self.assertIn("Destroy infrastructure", proc.stderr)

    def test_a_register_both_walks_reach_loads_once(self):
        os.makedirs(os.path.join(self.project, ".git"))
        self.register(DOORS)
        sub = os.path.join(self.project, "sub")
        os.makedirs(sub)
        code = ("import sys; sys.path.insert(0, sys.argv[1]); import guard_one_way_doors as g; "
                "print(len(g.load_doors(g.register_paths({'cwd': sys.argv[2]}))))")
        env = dict(os.environ, HOME=self.home, CLAUDE_PROJECT_DIR=self.project)
        out = subprocess.run([sys.executable, "-c", code, os.path.dirname(HOOK), sub],
                             capture_output=True, text=True, env=env, check=True).stdout
        self.assertEqual(int(out), len(DOORS["doors"]))

    def test_broken_register_blocks_all_but_the_repair_tools(self):
        self.register("{not json")
        decision, reason = self.run_hook("Bash", {"command": "ls"})
        self.assertEqual(decision, "deny")
        self.assertIn("invalid", reason)
        self.assertEqual(self.run_hook("Edit", {"file_path": "x"}), (None, ""))
        self.assertEqual(self.run_hook("apply_patch", {"command": "x"}, host="codex"), (None, ""))

    def test_broken_register_still_lets_skills_load_and_agents_start(self):
        # Neither acts on the world: a subagent's own tool calls still pass this guard.
        self.register("{not json")
        for tool in ("Skill", "Agent", "Task", "AskUserQuestion"):
            self.assertEqual(self.run_hook(tool, {"x": 1}), (None, ""), tool)

    def run_plugin_command(self, env_extra):
        """Run the command hooks/hooks.json registers, as a host's shell would."""
        with open(os.path.join(os.path.dirname(HOOK), "hooks.json")) as f:
            command = json.load(f)["hooks"]["PreToolUse"][0]["hooks"][0]["command"]
        env = {k: v for k, v in os.environ.items()
               if k not in ("CLAUDE_PLUGIN_ROOT", "PLUGIN_ROOT", "COPILOT_PLUGIN_ROOT")}
        env.update(HOME=self.home, CLAUDE_PROJECT_DIR=self.project, **env_extra)
        event = {"tool_name": "Bash", "tool_input": {"command": "tofu destroy"}, "cwd": self.project}
        return subprocess.run(["sh", "-c", command], input=json.dumps(event),
                              capture_output=True, text=True, env=env)

    def test_plugin_command_finds_the_guard_through_any_root_variable(self):
        self.register(DOORS)
        root = os.path.dirname(os.path.dirname(HOOK))
        for variable in ("CLAUDE_PLUGIN_ROOT", "PLUGIN_ROOT", "COPILOT_PLUGIN_ROOT"):
            proc = self.run_plugin_command({variable: root})
            self.assertEqual(proc.returncode, 2, variable)
            self.assertIn("Destroy infrastructure", proc.stderr, variable)

    def test_plugin_command_lets_tools_through_when_the_guard_is_missing(self):
        self.register(DOORS)
        proc = self.run_plugin_command({})
        self.assertEqual((proc.returncode, proc.stdout), (0, ""), proc.stderr)

    def test_unknown_action_counts_as_a_broken_register(self):
        self.register({"doors": [{"name": "x", "tool": "Bash", "action": "warn"}]})
        self.assertEqual(self.run_hook("Bash", {"command": "ls"})[0], "deny")

    def assert_broken_and_named(self, content):
        self.register(content)
        path = os.path.realpath(os.path.join(self.project, ".claude", "one-way-doors.json"))
        decision, reason = self.run_hook("Bash", {"command": "ls"})
        self.assertEqual(decision, "deny", content)
        self.assertIn("invalid", reason, content)
        self.assertIn(path, reason, content)

    def test_doors_that_are_not_a_list_of_objects_count_as_a_broken_register(self):
        for content in ({"doors": {}}, {"doors": "Bash"}, {"doors": ["Bash"]}, [], {}):
            self.assert_broken_and_named(content)

    def test_a_door_without_a_name_or_tool_counts_as_a_broken_register(self):
        self.assert_broken_and_named({"doors": [{"tool": "Bash", "match": "x"}]})
        self.assert_broken_and_named({"doors": [{"name": "x"}]})

    def test_every_broken_register_message_names_the_file(self):
        for content in ("{not json", {"doors": [{"name": "x", "tool": "("}]},
                        {"doors": [{"name": "x", "tool": "Bash", "action": "warn"}]}):
            self.assert_broken_and_named(content)


if __name__ == "__main__":
    unittest.main()
