# Niets met de hand. AGP genereert de keep-regels voor wat het manifest noemt (MainActivity,
# PriceWidget), en er is geen reflectie, geen layout-XML met eigen views en geen serialisatie via
# reflectie: JSON gaat door de eigen lezer in core/Json.kt. De enige layout-XML (widget.xml) bevat
# alleen framework-views, omdat RemoteViews niets anders toestaat.
