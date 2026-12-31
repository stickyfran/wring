package org.opengrind.facebookoauth

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle

internal object BrowserTab {
	private const val SERVICE_ACTION = "android.support.customtabs.action.CustomTabsService"
	private const val EXTRA_SESSION = "android.support.customtabs.extra.SESSION"
	private const val EXTRA_EPHEMERAL = "androidx.browser.customtabs.extra.ENABLE_EPHEMERAL_BROWSING"

	fun available(context: Context): Boolean = browserPackage(context) != null

	fun intent(context: Context, url: Uri): Intent? =
		browserPackage(context)?.let { browser ->
			Intent(Intent.ACTION_VIEW, url)
				.setPackage(browser)
				.putExtras(Bundle().apply { putBinder(EXTRA_SESSION, null) })
				.putExtra(EXTRA_EPHEMERAL, true)
		}

	private fun browserPackage(context: Context): String? {
		val packages = context.packageManager
		val supporting = packages
			.queryIntentServices(Intent(SERVICE_ACTION), 0)
			.map { it.serviceInfo.packageName }
		val preferred = packages
			.resolveActivity(Intent(Intent.ACTION_VIEW, Uri.parse("http://")), 0)
			?.activityInfo
			?.packageName
		return preferred.takeIf { it in supporting } ?: supporting.firstOrNull()
	}
}
