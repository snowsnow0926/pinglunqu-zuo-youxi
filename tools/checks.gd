extends SceneTree
var errors := 0
var stage: Node
var land: MeshInstance3D
var cam: Camera3D
func check(result: bool, text: String) -> void:
	if not result:
		errors += 1
		if errors<10: printerr(text)
func key(code: Key) -> void:
	var event := InputEventKey.new()
	event.physical_keycode = code
	event.pressed = true
	stage._unhandled_input(event)
func _initialize() -> void: run.call_deferred()
func run() -> void:
	stage = load("res://FirstLand.tscn").instantiate()
	root.add_child(stage)
	land = stage.land
	cam = stage.camera
	var start := cam.position
	var rng := RandomNumberGenerator.new()
	rng.seed = 108
	var n := 0
	for i in range(0,land.vertices.size(),15):
		var p: Vector3 = land.vertices[i]
		if Vector2(p.x,p.z).length()>1400.: continue
		var h: float = land.ground(p.x,p.z)
		check(absf(h-p.y)<.001,"ground height mismatch %s" % p)
		n+=1
	for i in 1000:
		var pos := Vector2.from_angle(rng.randf()*TAU)*rng.randf_range(0.,1400.)
		check(is_finite(land.ground(pos.x,pos.y)),"unreachable")
	var min_clearance := INF
	for i in 901:
		stage.film(i/60.0)
		var p := cam.position
		min_clearance=minf(min_clearance,p.y-land.ground(p.x,p.z))
	check(min_clearance>.65,"shot clipped ground")
	key(KEY_R)
	check(cam.position.is_equal_approx(start),"reset")
	for i in 1200: stage.advance(Vector3(0,0,-4.4),1./60)
	check(cam.position.z < -40,"walk stopped")
	key(KEY_SPACE)
	for i in 15: stage.advance(Vector3.ZERO,1./60)
	check(not stage.on_ground,"jump")
	for i in 120: stage.advance(Vector3.ZERO,1./60)
	check(stage.on_ground,"land")
	key(KEY_2)
	var base := cam.position
	key(KEY_F)
	for i in 60: stage.advance(Vector3.UP*12.,1./60)
	check(cam.position.y>base.y+8.,"flight")
	key(KEY_F)
	for i in 300: stage.advance(Vector3.ZERO,1./60)
	check(cam.position.distance_to(base)<.01,"land at second view")
	key(KEY_3)
	check(stage.flying and cam.position.y>50.,"aerial")
	key(KEY_C)
	check(stage.playing,"camera did not start")
	for i in 903: stage._process(1./60)
	check(not stage.playing and cam.position.distance_to(base)<.01,"cinematic endpoint")
	key(KEY_1)
	check(start.distance_to(cam.position)<.002,"spawn")
	key(KEY_E)
	check(not stage.ledger.veil.visible,"opened too far from stone")
	var dir: Vector3=stage.scenery.stone-start
	dir.y=0.
	for i in 240: stage.advance(dir.normalized()*9.4,1./60)
	check(stage.scenery.near_stone(cam.position),"cannot reach stone")
	check(cam.position.distance_to(stage.scenery.stone)>1.1,"passed through stone")
	key(KEY_E)
	var saved := cam.position
	stage._process(.1)
	key(KEY_2)
	check(stage.ledger.veil.visible and cam.position==saved,"input leaked through panel")
	key(KEY_ESCAPE)
	check(not stage.ledger.veil.visible,"cannot close ledger")
	key(KEY_F)
	key(KEY_E)
	check(stage.flying and stage.ledger.veil.visible,"E should read before ascending")
	key(KEY_E)
	check(not stage.ledger.veil.visible,"E should close")
	key(KEY_4)
	var toward := -Basis(Vector3.UP,cam.rotation.y).z
	check(toward.dot(Vector3(-.84,0.,.54).normalized())>.999,"city must face away from sun")
	for i in 1800: stage.advance(toward*9.4,1./60)
	check(cam.position.distance_to(start)>260.,"avenue blocked")
	print("Checked ",n," terrain vertices, 1000 points, 901 poses. Min film clearance ",min_clearance," m. ERRORS ",errors)
	quit(int(errors>0))
