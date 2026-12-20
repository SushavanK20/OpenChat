# OpenChat

A lightweight, responsive ChatGPT-style chat interface powered by OpenRouter.

## Setup

1. Install Python 3.10 or newer.
2. Install dependencies:

   ```powershell
   python -m pip install -r requirements.txt
   ```

3. Add your OpenRouter API key to `.env`:

   ```dotenv
   OPENROUTER_API_KEY=your_openrouter_api_key
   ```

4. Start the app:

   ```powershell
   python app.py
   ```

5. Open <http://127.0.0.1:5000>.

Set the model, OpenRouter endpoint, and reasoning option in `config.yml`. Assistant `reasoning_details` are kept in the returned message and included unchanged in subsequent requests.

## Production server

Gunicorn is intended for Linux, macOS, or WSL; it does not run natively on Windows. After installing dependencies, start the app with:

```sh
gunicorn --bind 0.0.0.0:8000 app:app
```

For local development on Windows, continue to use `python app.py`.
