extends Node
## Drop this Autoload on your Godot 4 project as "Arcade".
## Requires a thin JS bridge (see arcade_bridge.js) exported with the web build.
##
## Usage:
##   await Arcade.ready()
##   print(Arcade.player_name)

signal sdk_ready

var player_id := ""
var player_name := ""
var server_url := ""
var _ready_flag := false

func ready() -> void:
	if _ready_flag:
		return
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.__arcadeHubEnsure && window.__arcadeHubEnsure()")
		# Poll until the JS bridge finished ArcadeSDK.init()
		while not bool(JavaScriptBridge.eval("!!(window.__arcadeHub && window.__arcadeHub.ready)")):
			await get_tree().process_frame
		player_id = str(JavaScriptBridge.eval("window.__arcadeHub.player.id"))
		player_name = str(JavaScriptBridge.eval("window.__arcadeHub.player.displayName"))
		server_url = str(JavaScriptBridge.eval("window.__arcadeHub.serverUrl"))
	else:
		player_id = "local-dev"
		player_name = "Local Dev"
		server_url = "ws://127.0.0.1:2567"
	_ready_flag = true
	sdk_ready.emit()

func get_game_token() -> String:
	if not OS.has_feature("web"):
		return ""
	return str(JavaScriptBridge.eval("window.__arcadeHub.lastToken || ''"))

func request_token() -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.__arcadeHub && window.__arcadeHub.refreshToken && window.__arcadeHub.refreshToken()")

func submit_score(score: int) -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.__arcadeHub && window.__arcadeHub.submitScore && window.__arcadeHub.submitScore(%d)" % score)

func exit_to_arcade() -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.__arcadeHub && window.__arcadeHub.exit && window.__arcadeHub.exit()")
