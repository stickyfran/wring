use serde::{Deserialize, Serialize};
use tauri::plugin::mobile::PluginInvokeError;
use tauri::{AppHandle, Url};

use crate::api::oauth::android::plugin_handle;
use crate::api::oauth::{new_nonce, CANCELED};
use crate::error::AppError;

use super::dialog::{
	browser_dialog_url, result_from_redirect, BROWSER_CANCELLED,
	BROWSER_UNAVAILABLE, DIALOG_ERROR,
};
use super::Facebook;

#[derive(Serialize)]
struct BrowserRequest {
	url: String,
}

#[derive(Deserialize)]
struct BrowserRedirect {
	url: String,
}

/// `None` means the phone has no browser that can host the sign-in.
pub async fn fetch_access_token(
	app: &AppHandle,
) -> Result<Option<String>, AppError> {
	let Some(handle) = plugin_handle::<Facebook, _>(app) else {
		return Ok(None);
	};
	let state = new_nonce();
	let request = BrowserRequest {
		url: browser_dialog_url(&state)?.into(),
	};
	let redirect = match handle
		.run_mobile_plugin_async::<BrowserRedirect>("openBrowser", request)
		.await
	{
		Ok(redirect) => redirect,
		Err(PluginInvokeError::InvokeRejected(rejection)) => {
			return match rejection.message.as_deref() {
				Some(BROWSER_UNAVAILABLE) => Ok(None),
				Some(BROWSER_CANCELLED) => {
					Err(AppError::Auth(CANCELED.to_owned()))
				}
				reason => Err(AppError::Auth(format!(
					"browser sign-in failed: {}",
					reason.unwrap_or_default()
				))),
			};
		}
		Err(e) => {
			tracing::warn!("[fb-oauth] could not open the browser: {e}");
			return Ok(None);
		}
	};
	Url::parse(&redirect.url)
		.ok()
		.and_then(|url| result_from_redirect(&url, &state))
		.unwrap_or_else(|| Err(DIALOG_ERROR.to_owned()))
		.map(Some)
		.map_err(AppError::Auth)
}
