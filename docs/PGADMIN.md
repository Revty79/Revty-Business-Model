# Browse Revty with pgAdmin 4

pgAdmin is optional. Use it for local development only. The normal application and test runner work without it. The Compose profile connects to the Compose PostgreSQL volume. A native PostgreSQL cluster uses different storage.

### Using the installed Windows pgAdmin with the native cluster

Start the native database and initialize both environments as described in the [README](../README.md). Run `npm run pgadmin:servers`. Open pgAdmin 4 from the Windows Start menu. In **Tools → Import/Export Servers**, choose **Import**, select `.local/pgadmin-servers.json` in this project, review the three Revty entries and finish. Leave any option to remove existing server definitions **off**. The generated file uses 127.0.0.1 and DB_PORT, with no passwords. Use the database password fields below. A local desktop installation has its own sign-in or master password. The web login and port 5050 below apply to Compose.

## Start and sign in

1. Follow the [Compose setup](../README.md#docker-compose-alternative) through database initialization and client generation. For demonstration data, use `npm run db:seed` before creating an owner and `npm run test:db:seed` on an empty test database. A real local owner and the fictional development seed are alternatives.
2. Run `docker compose --profile inspection up -d pgadmin` from the project folder. The first launch may take a minute. Check `docker compose --profile inspection logs pgadmin` if it does not open.
3. Visit [http://localhost:5050](http://localhost:5050). Sign in with **PGADMIN_DEFAULT_EMAIL** and **PGADMIN_DEFAULT_PASSWORD** from your private `.env`. This is the pgAdmin application login. Keep it separate from the Revty owner account.
4. In **Object Explorer** expand **Revty local**. Double-click the connection you want. Enter the indicated database password from `.env` when asked. No production server is registered.

| Connection label | Database login | Password field | Access |
| --- | --- | --- | --- |
| Development \| READ ONLY \| revty_development | revty_inspect | INSPECT_PASSWORD | Read selected development data |
| Test \| READ ONLY \| revty_test | revty_inspect | INSPECT_PASSWORD | Read selected disposable test data |
| Development \| EDIT BUSINESS NAME \| revty_development | revty_editor | EDITOR_PASSWORD | Read selected data and update the development business name |

The pgAdmin login is initialized on first launch. Configuration and preferences persist in `pgadmin-data`. Server definitions load on first launch. Changing the initial password variables will not rotate stored accounts. Do not register the cluster administrator. Keep the port mapping on 127.0.0.1. To change only the port, edit PGADMIN_PORT and rerun the profile start command.

## Find and inspect records

- Expand the connection, then **Databases**. Check the exact database name and the connection label before every change. For an independent check, right-click the database, choose **Query Tool** and run `SELECT current_database(), current_user;` with the play button or F5.
- Open **Schemas → public → Tables**. Right-click **Business**, then **View/Edit Data → All Rows**. Try **Membership**, **BusinessSettings** and **AuditEvent** too. For relationships, expand a table's **Constraints** and select a foreign key, or open **Dependencies** and **Dependents**.
- For readable names and roles expand **Schemas → inspection → Views** and open **Partners**. Use **Invitations** for invitation status and timestamps. These views omit passwords, email addresses and token digests. Raw user, session, setup and invitation data is restricted. A permission error on those tables is expected.
- Use the grid's filter control to narrow results. In Query Tool you can run the following read-only search. Replace `Maya` with part of a name, or remove the WHERE line to list everyone.

```sql
SELECT current_database() AS database, current_user AS viewer, name, role, status
FROM inspection."Partners"
WHERE name ILIKE '%Maya%'
ORDER BY role, name;
```

- To export, open the desired table's **All Rows** grid, check any filters and row limits, and select **Download as CSV** in the results toolbar. Store exports privately outside Git. A filtered result contains only the returned rows.

## Edit a development record

1. Use the connection marked **EDIT BUSINESS NAME**. Confirm `revty_development` and `revty_editor` with the query above.
2. Open **public → Tables → Business → View/Edit Data → All Rows**. Double-click the **name** cell. Enter a meaningful business name of 1–80 characters. Use **Save Data Changes** to commit or cancel the edit before saving.
3. Refresh the grid, then reload Revty. A name change made with the editor creates a SETTINGS_CHANGED event with the database role. Use Revty for membership and security changes. The editor cannot change those records or connect to the test database.

## Refresh and stop

Close open data tabs and finish or roll back edits before running a reset. After a test run, reset or seed, right-click the database and select **Refresh**. Reopen **All Rows** or rerun the query. If cached objects are stale, disconnect and reconnect. A reset recreates the schema empty. Run the appropriate seed command to see the fictional scenario again.

Use `docker compose --profile inspection stop pgadmin` to stop just pgAdmin. The application keeps running. For additional help see the [container settings](https://www.pgadmin.org/docs/pgadmin4/latest/container_deployment.html), [server definitions](https://www.pgadmin.org/docs/pgadmin4/latest/import_export_servers.html) and [data grid guide](https://www.pgadmin.org/docs/pgadmin4/latest/editgrid.html).
