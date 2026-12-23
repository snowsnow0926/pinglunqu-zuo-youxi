extends CanvasLayer

signal look_at_city
const GOLD := Color("#ffe18a")
const MINT := Color("#8aead9")
const INK := Color("#103638")
const PAPER := Color("#fffcef")
var veil := ColorRect.new()
var panel := PanelContainer.new()
var prompt := Label.new()
var scroll := ScrollContainer.new()
var captured := false
var hint_time := 6.
var font := SystemFont.new()

func box(color: Color, radius: int, margin: int) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color=color
	style.set_corner_radius_all(radius)
	style.set_content_margin_all(margin)
	return style

func label(parent: Control, text: String, size: int, color: Color) -> Label:
	var line := Label.new()
	line.text=text
	line.add_theme_font_override("font",font)
	line.add_theme_font_size_override("font_size",size)
	line.add_theme_color_override("font_color",color)
	line.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
	parent.add_child(line)
	return line

func button(row: HBoxContainer, text: String, primary: bool) -> Button:
	var btn := Button.new()
	btn.text=text
	btn.add_theme_font_override("font",font)
	btn.add_theme_font_size_override("font_size",17)
	btn.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	for state in ["normal","hover","pressed","focus"]:
		var bg := GOLD if primary else Color("#295052")
		btn.add_theme_stylebox_override(state,box(bg if state=="normal" else bg.lightened(.15),22,10))
		btn.add_theme_color_override("font_"+("" if state=="normal" else state+"_")+"color",INK if primary else PAPER)
	row.add_child(btn)
	return btn

func _ready() -> void:
	var data: Dictionary=JSON.parse_string(FileAccess.get_file_as_string("res://world/chronicle.json"))
	font.font_names=PackedStringArray(["Microsoft YaHei","PingFang SC","Noto Sans CJK SC","Segoe UI Emoji"])
	add_child(prompt)
	prompt.mouse_filter=Control.MOUSE_FILTER_IGNORE
	prompt.add_theme_font_override("font",font)
	prompt.add_theme_font_size_override("font_size",18)
	prompt.add_theme_color_override("font_color",GOLD)
	prompt.add_theme_stylebox_override("normal",box(Color("#0c3334ef"),30,14))
	prompt.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	prompt.hide()
	add_child(veil)
	veil.color=Color("#041d24a6")
	veil.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	veil.hide()
	veil.add_child(panel)
	var style := box(Color("#12383e"),22,24)
	style.border_color=Color("#ffe6a88c")
	style.set_border_width_all(1)
	panel.add_theme_stylebox_override("panel",style)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation",10)
	panel.add_child(column)
	label(column,"评论石碑",28,GOLD)
	label(column,"B 站收录 %d 条　·　北京时间" % data.entries.size(),15,Color("#bedbd3"))
	scroll.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED
	scroll.size_flags_vertical=Control.SIZE_EXPAND_FILL
	column.add_child(scroll)
	var entries := VBoxContainer.new()
	entries.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	entries.add_theme_constant_override("separation",9)
	scroll.add_child(entries)
	for item in data.entries:
		entries.add_child(HSeparator.new())
		label(entries,item.author,19,MINT)
		label(entries,item.text,18,PAPER)
		label(entries,"v%s　%s" % [item.version,item.change],16,GOLD)
		label(entries,"生效于 "+item.effective,15,Color("#bedbd3"))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation",12)
	column.add_child(row)
	button(row,"继续探索",false).pressed.connect(close)
	button(row,"望向蔓生之城",true).pressed.connect(func():
		close()
		look_at_city.emit())
	get_viewport().size_changed.connect(layout)
	layout()

func layout() -> void:
	var view := get_viewport().get_visible_rect().size
	panel.size=Vector2(620,564).min(view-Vector2(34,28))
	panel.position=(view-panel.size)*.5

func update_hint(nearby: bool, delta: float) -> void:
	hint_time-=delta
	prompt.visible=not veil.visible and (nearby or hint_time>0.)
	if not prompt.visible: return
	var view := get_viewport().get_visible_rect().size
	prompt.text="   E    查看评论石碑   " if nearby else "  1.1　·　走近石碑按 E　·　4 望向巨城　·　F 飞行  "
	prompt.reset_size()
	prompt.position=Vector2((view.x-prompt.size.x)*.5,view.y*.88-prompt.size.y*.5).round()

func open() -> void:
	captured=Input.mouse_mode==Input.MOUSE_MODE_CAPTURED
	Input.mouse_mode=Input.MOUSE_MODE_VISIBLE
	prompt.hide()
	veil.show()
	scroll.scroll_vertical=0
	layout()

func close() -> void:
	veil.hide()
	if captured: Input.mouse_mode=Input.MOUSE_MODE_CAPTURED
