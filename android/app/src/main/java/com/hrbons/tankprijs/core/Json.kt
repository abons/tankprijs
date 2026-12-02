package com.hrbons.tankprijs.core

/**
 * Een kleine JSON-lezer en -schrijver, zonder Android en zonder library.
 *
 * Waarom niet `org.json` uit het framework: in een JVM-unittest staat daar de "mockable" android.jar
 * op de classpath, waarin elke methode `RuntimeException("Stub!")` gooit. wordguesser-src lost dat op
 * door de echte `org.json:json` als testdependency toe te voegen; dan draait de test wel, maar op een
 * andere implementatie dan het toestel (Android's org.json is een eigen fork met eigen randgevallen
 * rond getallen). Hier is het inlezen het contract zelf, dus de test moet exact de code draaien die op
 * het toestel draait. Deze lezer is puur Kotlin, dus dat is zo, en de hele `core`-map compileert en
 * test zonder Android.
 *
 * Uitvoer van [parse]: `Map<String, Any?>` (volgorde behouden), `List<Any?>`, `String`, `Long` voor
 * gehele getallen zonder breuk of exponent, anders `Double`, `Boolean` of `null`.
 * Het is geen volledige validator (bijvoorbeeld voorloopnullen worden geaccepteerd); het weigert
 * wel alles wat de structuur breekt, met de positie in de melding.
 */
object Json {

    class ParseException(message: String) : IllegalArgumentException(message)

    fun parse(text: String): Any? {
        val r = Reader(text)
        r.skipWs()
        val v = r.value()
        r.skipWs()
        if (r.i != text.length) r.fail("tekst na het einde")
        return v
    }

    private class Reader(val s: String) {
        var i = 0

        fun fail(what: String): Nothing = throw ParseException("JSON: $what op positie $i")

        fun skipWs() {
            while (i < s.length) {
                val c = s[i]
                if (c == ' ' || c == '\n' || c == '\r' || c == '\t') i++ else break
            }
        }

        fun value(): Any? {
            if (i >= s.length) fail("onverwacht einde")
            return when (val c = s[i]) {
                '{' -> obj()
                '[' -> arr()
                '"' -> str()
                't' -> word("true", true)
                'f' -> word("false", false)
                'n' -> word("null", null)
                else -> if (c == '-' || c in '0'..'9') num() else fail("onverwacht teken '$c'")
            }
        }

        private fun word(w: String, v: Any?): Any? {
            if (!s.startsWith(w, i)) fail("ongeldig woord")
            i += w.length
            return v
        }

        private fun obj(): Map<String, Any?> {
            val m = LinkedHashMap<String, Any?>()
            i++ // {
            skipWs()
            if (i < s.length && s[i] == '}') { i++; return m }
            while (true) {
                skipWs()
                if (i >= s.length || s[i] != '"') fail("sleutel verwacht")
                val k = str()
                skipWs()
                if (i >= s.length || s[i] != ':') fail("':' verwacht")
                i++
                skipWs()
                m[k] = value()
                skipWs()
                if (i >= s.length) fail("onverwacht einde in object")
                when (s[i]) {
                    ',' -> i++
                    '}' -> { i++; return m }
                    else -> fail("',' of '}' verwacht")
                }
            }
        }

        private fun arr(): List<Any?> {
            val a = ArrayList<Any?>()
            i++ // [
            skipWs()
            if (i < s.length && s[i] == ']') { i++; return a }
            while (true) {
                skipWs()
                a.add(value())
                skipWs()
                if (i >= s.length) fail("onverwacht einde in array")
                when (s[i]) {
                    ',' -> i++
                    ']' -> { i++; return a }
                    else -> fail("',' of ']' verwacht")
                }
            }
        }

        private fun str(): String {
            i++ // "
            val sb = StringBuilder()
            while (true) {
                if (i >= s.length) fail("onafgesloten tekst")
                val c = s[i++]
                when {
                    c == '"' -> return sb.toString()
                    c == '\\' -> {
                        if (i >= s.length) fail("onafgesloten escape")
                        when (val e = s[i++]) {
                            '"' -> sb.append('"')
                            '\\' -> sb.append('\\')
                            '/' -> sb.append('/')
                            'b' -> sb.append('\b')
                            'f' -> sb.append('\u000C')
                            'n' -> sb.append('\n')
                            'r' -> sb.append('\r')
                            't' -> sb.append('\t')
                            'u' -> {
                                if (i + 4 > s.length) fail("korte \\u-escape")
                                val code = s.substring(i, i + 4).toIntOrNull(16) ?: fail("ongeldige \\u-escape")
                                sb.append(code.toChar())
                                i += 4
                            }
                            else -> fail("onbekende escape '\\$e'")
                        }
                    }
                    c < ' ' -> fail("stuurteken in tekst")
                    else -> sb.append(c)
                }
            }
        }

        private fun num(): Any {
            val start = i
            if (s[i] == '-') i++
            var integral = true
            while (i < s.length) {
                val c = s[i]
                if (c in '0'..'9') i++
                else if (c == '.' || c == 'e' || c == 'E' || c == '+' || c == '-') { integral = false; i++ }
                else break
            }
            val t = s.substring(start, i)
            if (t == "-" || t.isEmpty()) fail("getal verwacht")
            if (integral) t.toLongOrNull()?.let { return it }
            return t.toDoubleOrNull() ?: fail("ongeldig getal '$t'")
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Schrijven (alleen voor de eigen snapshot; de gepubliceerde data schrijft de bouwstap)
    // ---------------------------------------------------------------------------------------------

    fun write(v: Any?): String = StringBuilder().also { writeTo(it, v) }.toString()

    private fun writeTo(sb: StringBuilder, v: Any?) {
        when (v) {
            null -> sb.append("null")
            is String -> quote(sb, v)
            is Boolean -> sb.append(v)
            is Int, is Long -> sb.append(v)
            // Double: Kotlin schrijft 52.0907 als "52.0907" en 5.0 als "5.0"; beide geldige JSON.
            is Double -> if (v.isFinite()) sb.append(v) else sb.append("null")
            is IntArray -> {
                sb.append('[')
                for (k in v.indices) { if (k > 0) sb.append(','); sb.append(v[k]) }
                sb.append(']')
            }
            is Map<*, *> -> {
                sb.append('{')
                var first = true
                for ((k, x) in v) {
                    if (!first) sb.append(',')
                    first = false
                    quote(sb, k.toString())
                    sb.append(':')
                    writeTo(sb, x)
                }
                sb.append('}')
            }
            is List<*> -> {
                sb.append('[')
                for (k in v.indices) { if (k > 0) sb.append(','); writeTo(sb, v[k]) }
                sb.append(']')
            }
            else -> throw IllegalArgumentException("JSON: kan ${v::class.java.simpleName} niet schrijven")
        }
    }

    private fun quote(sb: StringBuilder, s: String) {
        sb.append('"')
        for (c in s) {
            when {
                c == '"' -> sb.append("\\\"")
                c == '\\' -> sb.append("\\\\")
                c == '\n' -> sb.append("\\n")
                c == '\r' -> sb.append("\\r")
                c == '\t' -> sb.append("\\t")
                // Niet String.format: dat volgt de taal van het toestel, en die kan andere cijfers hebben.
                c < ' ' -> sb.append("\\u").append(Integer.toHexString(c.code).padStart(4, '0'))
                else -> sb.append(c)
            }
        }
        sb.append('"')
    }
}
