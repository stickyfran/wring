package org.opengrind.facebookoauth

import android.app.Activity
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.opengrind.FacebookOauthActivity
import org.opengrind.launchForResult

@InvokeArg
internal class BrowserArgs {
	lateinit var url: String
}

@TauriPlugin
class FacebookOauthPlugin(private val activity: Activity) : Plugin(activity) {

	@Command
	fun openBrowser(invoke: Invoke) {
		val url = invoke.parseArgs(BrowserArgs::class.java).url
		if (!BrowserTab.available(activity)) {
			invoke.reject(ERROR_UNAVAILABLE)
			return
		}
		activity.launchForResult(FacebookBrowserActivity.signInIntent(activity, url)) { result ->
			val redirect = result.data?.data
			if (redirect == null) {
				invoke.reject(ERROR_CANCELLED)
			} else {
				invoke.resolve(JSObject().apply { put("url", redirect.toString()) })
			}
		}
	}

	@Command
	fun dismiss(invoke: Invoke) {
		FacebookOauthActivity.dismiss()
		invoke.resolve(JSObject())
	}

	@Command
	fun clearProfile(invoke: Invoke) {
		FacebookOauthActivity.clearIsolatedProfile()
		invoke.resolve(JSObject())
	}

	private companion object {
		const val ERROR_UNAVAILABLE = "browser-unavailable"
		const val ERROR_CANCELLED = "browser-cancelled"
	}
}
