package org.opengrind.facebookoauth

import android.app.Activity
import android.os.Bundle

class FacebookRedirectActivity : Activity() {
	override fun onCreate(savedInstanceState: Bundle?) {
		super.onCreate(savedInstanceState)
		startActivity(FacebookBrowserActivity.redirectIntent(this, intent?.data))
		finish()
	}
}
