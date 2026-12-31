package org.opengrind.facebookoauth

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import org.opengrind.disguise.Disguise

class FacebookBrowserActivity : Activity() {
	private var opened = false

	override fun onCreate(savedInstanceState: Bundle?) {
		super.onCreate(savedInstanceState)
		opened = savedInstanceState?.getBoolean(STATE_OPENED) ?: false
	}

	override fun onResume() {
		super.onResume()
		if (isFinishing) return
		val url = intent.getStringExtra(EXTRA_URL)
		if (url == null) {
			startActivity(Disguise.launchIntent(this))
			finish()
			return
		}
		val tab = if (opened) null else BrowserTab.intent(this, Uri.parse(url))
		if (tab == null) {
			finish()
			return
		}
		opened = true
		startActivity(tab)
	}

	override fun onNewIntent(intent: Intent) {
		super.onNewIntent(intent)
		intent.data?.let { setResult(RESULT_OK, Intent().setData(it)) }
		finish()
	}

	override fun onSaveInstanceState(outState: Bundle) {
		super.onSaveInstanceState(outState)
		outState.putBoolean(STATE_OPENED, opened)
	}

	companion object {
		private const val EXTRA_URL = "org.opengrind.facebookoauth.extra.URL"
		private const val STATE_OPENED = "opened"

		fun signInIntent(context: Context, url: String): Intent =
			Intent(context, FacebookBrowserActivity::class.java).putExtra(EXTRA_URL, url)

		fun redirectIntent(context: Context, redirect: Uri?): Intent =
			Intent(context, FacebookBrowserActivity::class.java)
				.setData(redirect)
				.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
	}
}
