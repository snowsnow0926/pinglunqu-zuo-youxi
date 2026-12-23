extends SceneTree
func _initialize() -> void:
	var dest := FileAccess.open("res://GODOT-LICENSE.txt",FileAccess.WRITE)
	dest.store_line(Engine.get_license_text())
	var entries := Engine.get_copyright_info()
	for item in entries:
		dest.store_line("\n"+item.name)
		for part in item.parts:
			dest.store_line("License: "+part.license)
			for line in part.copyright:
				dest.store_line("Copyright "+line)
	var licenses := Engine.get_license_info()
	for name in licenses:
		dest.store_line("\n"+name)
		dest.store_line(licenses[name])
	dest.close()
	quit()
